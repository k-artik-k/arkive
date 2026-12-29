// Deterministic rule-based subtitle suggestion builder.
// Prefers clean, complete one-sentence/clause lines over keyword tag dumps or mid-thought "..." cuts.

import { scoreCandidateWithModel } from './personal-model.js';
import { isStopword } from './stopwords.js';
import { collapseStretchedLetters, stemSimpleKey, tokenizeText } from './text-extractor.js';

function getCoreSet(text) {
  return new Set(
    tokenizeText(text)
      .filter((t) => !t.isGibberish && !t.isContraction && !isStopword(t.norm))
      .map((t) => stemSimpleKey(t.norm))
  );
}

function overlapRatio(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const t of setA) {
    if (setB.has(t)) shared += 1;
  }
  return shared / Math.min(setA.size, setB.size);
}

function polishSentenceText(text) {
  let out = String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/^[,:;—–\-\s"“”]+|[\s,;—–\-"“”]+$/g, '')
    .trim();
  // Remove dangling single straight quote left behind when splitting around dialogue
  if ((out.match(/"/g) || []).length === 1) {
    out = out.replace(/"/g, '').trim();
  }
  // Remove leading/trailing coordinating conjunction fragments left by clause splitting
  out = out
    .replace(/^(?:and|but|or|so|yet)\s+/i, '')
    .replace(/\s+(?:and|but|or|so|because|while|when|that)\.?$/i, '')
    .trim();
  if (!out) return '';
  // Gently normalize expressive stretched Latin words ("sooooo goood" -> "so good")
  out = out
    .split(' ')
    .map((word) => {
      if (/[\u0C00-\u0C7F]/.test(word) || !/([a-zA-Z])\1{2,}/.test(word)) return word;
      return word.replace(/[a-zA-Z]+/g, (part) => collapseStretchedLetters(part));
    })
    .join(' ');
  if (!/[\u0C00-\u0C7F]/.test(out)) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }
  return out;
}

/**
 * Pick a clean, grammatically complete clause (5-16 words) without chopping mid-phrase with "...".
 */
function toCompleteReadableLine(sentenceText, titleCore) {
  const full = polishSentenceText(sentenceText);
  const fullWords = full.split(/\s+/).filter(Boolean);
  if (fullWords.length >= 4 && fullWords.length <= 16 && full.length <= 110) {
    return full;
  }

  // Split into natural clauses at punctuation boundaries and pick the richest complete clause
  const clauses = full
    .split(/(?:[;—–]+|,\s+(?=(?:and|but|while|so|then|after|before|my|we|i|the|he|she|it|there|everyone|nobody)\b)|,\s+)/i)
    .map((c) => polishSentenceText(c))
    .filter(Boolean);

  let best = '';
  let bestScore = -1;
  for (const cl of clauses) {
    const words = cl.split(/\s+/).filter(Boolean);
    if (words.length < 4 || words.length > 16 || cl.length > 105) continue;
    const core = getCoreSet(cl);
    const freshCount = [...core].filter((t) => !titleCore.has(t)).length;
    if (freshCount < 2) continue;
    // Slight preference for complete thoughts around 7-13 words
    const fit = words.length >= 6 && words.length <= 13 ? 1.0 : 0.45;
    const score = freshCount * 1.2 + fit;
    if (score > bestScore) {
      bestScore = score;
      best = cl;
    }
  }
  return best;
}

/**
 * Generate 0-3 concise, deterministic subtitles that complement the active or top title.
 */
export function generateSubtitleSuggestions(
  extracted,
  analysis,
  titles,
  { existingTitle = '', max = 3, offset = 0, personalModel = null } = {}
) {
  const { sentences = [], scriptProfile = {} } = extracted;
  const { keywords = [], phrases = [], rankedSentences = [], totalContentTokens = 0 } = analysis;

  if (sentences.length === 0 || totalContentTokens < 3) {
    return { subtitles: [], totalPool: 0 };
  }

  const primaryTitleText = existingTitle.trim() || titles[0]?.text || '';
  const titleCore = getCoreSet(primaryTitleText);
  const isTeluguPrimary = scriptProfile.primaryMode === 'telugu';

  const pool = [];
  const seen = new Set();

  function pushSub(rawText, style, priority) {
    const text = polishSentenceText(rawText);
    if (!text || text.length < 6 || text.length > 115) return;
    const key = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
    if (!key || seen.has(key)) return;
    const core = getCoreSet(text);
    if (core.size === 0) return;
    if (titleCore.size > 0 && overlapRatio(core, titleCore) >= 0.85 && core.size <= titleCore.size + 1) {
      return;
    }
    seen.add(key);
    pool.push({ text, style, core, priority });
  }

  // 1) Ranked complete sentences or clean clauses (preferred — reads like a real human subtitle!)
  const sentenceSources = rankedSentences.length > 0
    ? rankedSentences
    : sentences.map((sent) => ({ sent, score: 1 }));

  let addedSentences = 0;
  for (const item of sentenceSources) {
    if (addedSentences >= 4) break;
    if (item.sent.tokens.some((t) => t.isGibberish)) continue;
    const readable = toCompleteReadableLine(item.sent.text, titleCore);
    if (!readable) continue;
    const core = getCoreSet(readable);
    const freshCount = [...core].filter((t) => !titleCore.has(t)).length;
    if (freshCount < 2) continue;

    // Slight boost for closing reflection / crisp shorter lines
    const basePriority = item.sent.isClosing ? 98 : item.sent.isQuestion ? 92 : 95;
    pushSub(readable, addedSentences === 0 ? 'excerpt' : 'reflection', basePriority - addedSentences * 2);
    addedSentences += 1;
  }

  // 2) Clean secondary paired thread (ONLY crisp noun phrases, never dangling verbs/contractions)
  const cleanPhrases = phrases.filter((p) => !p.hasVerbLike);
  const cleanKeywords = keywords.filter(
    (k) => !k.isWeakHead && !k.isVerbLike && !k.isAdjLike && !(k.hasTelugu && k.norm.length >= 5 && k.norm.endsWith('ాల'))
  );

  const secondaryItems = [];
  const usedSecCore = new Set(titleCore);
  for (const ph of cleanPhrases) {
    if (secondaryItems.length >= 3) break;
    const phCore = getCoreSet(ph.display);
    if (phCore.size === 0 || overlapRatio(phCore, usedSecCore) >= 0.5) continue;
    secondaryItems.push(ph.display);
    for (const t of phCore) usedSecCore.add(t);
  }
  if (secondaryItems.length < 2) {
    for (const kw of cleanKeywords) {
      if (secondaryItems.length >= 3) break;
      if (usedSecCore.has(kw.key)) continue;
      secondaryItems.push(kw.display);
      usedSecCore.add(kw.key);
    }
  }

  if (secondaryItems.length >= 2) {
    const pairText = isTeluguPrimary
      ? `${secondaryItems[0]} — ${secondaryItems[1]}`
      : `${secondaryItems[0]} · ${secondaryItems[1]}`;
    pushSub(pairText, 'themes', addedSentences >= 2 ? 78 : 88);
  }

  // Apply local personal re-ranker adjustment (strictly 0 when untrained)
  if (personalModel) {
    for (const item of pool) {
      item.priority += scoreCandidateWithModel(personalModel, item, 'subtitle');
    }
  }

  pool.sort((a, b) => b.priority - a.priority || a.text.localeCompare(b.text));

  const effectiveMax = totalContentTokens < 6 ? Math.min(max, 1) : max;
  const rotatedPool = pool.length > 0 && offset > 0
    ? [...pool.slice(offset % pool.length), ...pool.slice(0, offset % pool.length)]
    : pool;

  const selected = [];
  for (const item of rotatedPool) {
    if (selected.length >= effectiveMax) break;
    if (selected.some((prev) => overlapRatio(item.core, prev.core) >= 0.65)) continue;
    selected.push({ text: item.text, style: item.style, core: item.core });
  }

  if (selected.length < Math.min(effectiveMax, 2)) {
    for (const item of pool) {
      if (selected.length >= effectiveMax) break;
      if (selected.some((s) => s.text === item.text)) continue;
      selected.push({ text: item.text, style: item.style, core: item.core });
    }
  }

  return {
    subtitles: selected.map(({ text, style }) => ({ text, style })),
    totalPool: pool.length,
  };
}
