// Deterministic rule-based title suggestion builder.
// Supports English, Telugu script, and mixed Telugu + English (Tenglish) without inventing facts.

import { scoreCandidateWithModel } from './personal-model.js';
import { GENERIC_TITLES, isSpanConnector, isStopword, isWeakTitleHead } from './stopwords.js';
import { normalizeDisplayToken, stemSimpleKey, tokenizeText } from './text-extractor.js';

function tokenOverlap(aTokens, bTokens) {
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  if (setA.size === 0 || setB.size === 0) return 0;
  let common = 0;
  for (const t of setA) {
    if (setB.has(t)) common += 1;
  }
  // Jaccard similarity: prevents a 4-word paired/descriptive title from being discarded
  // purely because it contains a 2-word minimal anchor title.
  return common / (setA.size + setB.size - common);
}

function getCoreTokens(text) {
  return tokenizeText(text)
    .filter((t) => !t.isGibberish && !t.isContraction && !isStopword(t.norm))
    .map((t) => stemSimpleKey(t.norm));
}

function normalizeTitleText(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,:;!?\-–—"“”'‘’]+|[\s.,:;!?\-–—"“”'‘’]+$/g, '')
    .replace(/\.{2,}/g, '')
    .trim();
}

function isCleanEdgeWord(tok) {
  if (!tok || tok.isGibberish || tok.isContraction) return false;
  if (isStopword(tok.norm)) return false;
  if (isSpanConnector(tok.norm)) return false;
  if (isWeakTitleHead(tok.norm)) return false;
  if (tok.hasTelugu && tok.norm.length >= 5 && tok.norm.endsWith('ాల')) return false;
  return true;
}

function isValidTitleCandidate(text, { allowQuestion = false } = {}) {
  const isQ = allowQuestion && String(text || '').trim().endsWith('?');
  const cleaned = normalizeTitleText(text);
  if (!cleaned || cleaned.length < 3 || cleaned.length > 62) return false;
  if (GENERIC_TITLES.has(cleaned.toLowerCase())) return false;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length > 7) return false;

  const toks = tokenizeText(cleaned);
  if (toks.length === 0) return false;
  if (toks.some((t) => t.isGibberish || t.isContraction)) return false;

  const first = toks[0];
  const last = toks[toks.length - 1];
  if (!isQ) {
    if (!first.isNumber && !isCleanEdgeWord(first) && !/^(?:a|an|the)$/i.test(first.norm)) {
      return false;
    }
    if (!last.isNumber && !isCleanEdgeWord(last)) {
      return false;
    }
  }
  const core = getCoreTokens(cleaned);
  return core.length >= 1;
}

function areDistinctTopics(a, b) {
  return tokenOverlap(getCoreTokens(a), getCoreTokens(b)) < 0.45;
}

function formatShortHeadline(rawText) {
  const cleaned = normalizeTitleText(rawText);
  if (!cleaned) return '';
  if (/[\u0C00-\u0C7F]/.test(cleaned)) return cleaned;

  const rawArr = cleaned.split(' ');
  return rawArr
    .map((w, idx) => {
      const bare = w.replace(/[^a-zA-Z0-9'.-]/g, '');
      if (!bare) return w;
      const lower = bare.toLowerCase();
      const followedByNumber = idx + 1 < rawArr.length && /^\d/.test(rawArr[idx + 1]);
      if (idx > 0 && isSpanConnector(lower) && lower.length <= 3 && !(lower === 'day' && followedByNumber)) {
        return lower;
      }
      if (lower === 'day' && followedByNumber) return 'Day';
      return normalizeDisplayToken(bare);
    })
    .join(' ');
}

function shortenClauseToTitle(sentence, maxWords = 6) {
  if (!sentence?.text) return '';
  const clauses = sentence.text
    .split(/[,;—–]+|\s+-\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  let best = '';
  let bestScore = -1;
  for (const cl of clauses) {
    const toks = tokenizeText(cl).filter((t) => !t.isGibberish);
    if (toks.length < 2 || toks.length > maxWords) continue;
    if (toks.some((t) => t.isContraction)) continue;
    const meaningful = toks.filter((t) => !isStopword(t.norm) && !isWeakTitleHead(t.norm)).length;
    if (meaningful < 1) continue;
    // Skip Telugu clauses that look like full "today I went to X" diary openers
    if (/[\u0C00-\u0C7F]/.test(cl) && /(?:ఈరోజు|నేను)/.test(cl) && toks.length >= 4) continue;
    const score = meaningful * 1.4 - Math.abs(toks.length - 4) * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = cl;
    }
  }
  if (!best) return '';
  const formatted = formatShortHeadline(best);
  return sentence.isQuestion ? `${formatted}?` : formatted;
}

/**
 * Generate 0-5 diverse, deterministic title suggestions strictly grounded in entry text.
 */
export function generateTitleSuggestions(extracted, analysis, { max = 5, offset = 0, personalModel = null } = {}) {
  const { sentences = [], scriptProfile = {} } = extracted;
  const {
    keywords = [],
    phrases = [],
    spans = [],
    clausePairs = [],
    timeWords = [],
    totalContentTokens = 0,
  } = analysis;

  if (sentences.length === 0 || totalContentTokens === 0) {
    return { titles: [], totalPool: 0 };
  }

  const isTeluguPrimary = scriptProfile.primaryMode === 'telugu';
  const pool = [];
  const seenKeys = new Set();

  function pushCandidate(rawText, style, priority, opts = {}) {
    const isQ = Boolean(opts.allowQuestion) && String(rawText).trim().endsWith('?');
    const base = normalizeTitleText(rawText);
    const text = isQ ? `${base}?` : base;
    if (!isValidTitleCandidate(text, opts)) return;
    const dedupeKey = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
    if (!dedupeKey || seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    pool.push({ text, style, core: getCoreTokens(text), priority });
  }

  // Filter clean noun anchors (never weak heads, standalone adjectives, contractions, or verb-like Tenglish/Telugu)
  const cleanPhrases = phrases.filter((p) => !p.hasVerbLike);
  const cleanKeywords = keywords.filter(
    (k) => !k.isWeakHead && !k.isVerbLike && !k.isAdjLike && !(k.hasTelugu && k.norm.length >= 5 && k.norm.endsWith('ాల'))
  );

  // 1) Minimal: strongest concrete noun phrase (or keyword for very short entries)
  if (cleanPhrases.length > 0) {
    pushCandidate(cleanPhrases[0].display, 'minimal', 100);
    if (cleanPhrases.length > 1) {
      pushCandidate(cleanPhrases[1].display, 'minimal', 86);
    }
    if (cleanPhrases.length > 2) {
      pushCandidate(cleanPhrases[2].display, 'minimal', 72);
    }
  } else if (cleanKeywords.length > 0) {
    pushCandidate(cleanKeywords[0].display, 'minimal', 100);
  }

  // 2) Natural span directly lifted from entry (e.g. "Walk Along the Pier", "Debugging the Router Firmware")
  for (const sp of spans.slice(0, 4)) {
    const basePriority = sp.hasConnector ? 98 : 88;
    pushCandidate(sp.display, sp.hasConnector ? 'descriptive' : 'concise', basePriority - spans.indexOf(sp) * 3);
  }

  // 3) Grounded two-anchor pairing (only crisp noun phrases, never awkward verb fragments)
  const anchors = [];
  for (const ph of cleanPhrases) {
    if (anchors.length >= 4) break;
    if (anchors.every((a) => areDistinctTopics(a.display, ph.display))) {
      anchors.push(ph);
    }
  }
  if (anchors.length < 2) {
    for (const kw of cleanKeywords) {
      if (anchors.length >= 4) break;
      if (anchors.every((a) => areDistinctTopics(a.display, kw.display))) {
        anchors.push(kw);
      }
    }
  }

  if (!isTeluguPrimary) {
    if (anchors.length >= 2 && anchors[0].hasTelugu === anchors[1].hasTelugu) {
      pushCandidate(`${anchors[0].display} and ${anchors[1].display}`, 'paired', 93);
    }
    if (anchors.length >= 3 && anchors[0].hasTelugu === anchors[2].hasTelugu) {
      pushCandidate(`${anchors[0].display} and ${anchors[2].display}`, 'paired', 77);
    }
  } else if (anchors.length >= 2) {
    // Clean Telugu pair separated cleanly with em-dash (reads far more naturally than joining inflected verbs with మరియు)
    pushCandidate(`${anchors[0].display} — ${anchors[1].display}`, 'paired', 90);
  }

  // 4) Same-clause reflective tone + time framing (strictly co-occurring within <= 2 tokens!)
  for (const pair of clausePairs.slice(0, 2)) {
    pushCandidate(pair.text, 'literary', 84);
  }

  // 5) Concise time-anchored topic (only when English time word appears and phrase lacks it)
  if (!isTeluguPrimary && totalContentTokens >= 8 && cleanPhrases.length > 0) {
    const observedTime = timeWords.find((w) => !/[\u0C00-\u0C7F]/.test(w));
    const topAnchor = cleanPhrases[0];
    if (observedTime && !topAnchor.display.toLowerCase().includes(observedTime)) {
      const capTime = normalizeDisplayToken(observedTime);
      pushCandidate(`${capTime} ${topAnchor.display}`, 'reflective', 74);
    }
  }

  // 6) Crisp bilingual anchor pair for mixed Telugu + English entries
  if (scriptProfile.primaryMode === 'mixed') {
    const telAnchor = cleanPhrases.find((p) => p.hasTelugu) || cleanKeywords.find((k) => k.hasTelugu);
    const latAnchor = cleanPhrases.find((p) => !p.hasTelugu) || cleanKeywords.find((k) => !k.hasTelugu);
    if (telAnchor && latAnchor && areDistinctTopics(telAnchor.display, latAnchor.display)) {
      pushCandidate(`${latAnchor.display} — ${telAnchor.display}`, 'bilingual', 85);
    }
  }

  // 7) Meaningful short question headline from the entry (when present)
  const shortQuestion = sentences.find((s) => s.isQuestion && s.tokens.length >= 4 && s.tokens.length <= 8);
  if (shortQuestion) {
    const q = shortenClauseToTitle(shortQuestion, 7);
    if (q) pushCandidate(q, 'reflective', 79, { allowQuestion: true });
  }

  // 8) Clean short clause from opening or high-signal sentence (if not already covered)
  const candidateClauseSent = sentences.find((s) => s.isOpening && s.tokens.length >= 3 && s.tokens.length <= 7);
  if (candidateClauseSent) {
    const cl = shortenClauseToTitle(candidateClauseSent, 6);
    if (cl) pushCandidate(cl, 'concise', 75);
  }

  // 9) Secondary crisp noun keywords (skip single words already contained inside a multi-word pool candidate)
  const usedPhraseTokens = new Set(pool.flatMap((item) => (item.core.length >= 2 ? item.core : [])));
  if (totalContentTokens >= 6 && cleanPhrases.length < 3) {
    for (let i = 0; i < Math.min(cleanKeywords.length, 6); i++) {
      if (usedPhraseTokens.has(cleanKeywords[i].key)) continue;
      pushCandidate(cleanKeywords[i].display, 'minimal', 64 - i);
    }
  }

  // Apply local personal re-ranker adjustment (strictly 0 when untrained)
  if (personalModel) {
    for (const item of pool) {
      item.priority += scoreCandidateWithModel(personalModel, item, 'title');
    }
  }

  pool.sort((a, b) => b.priority - a.priority || a.text.localeCompare(b.text));

  // For very short entries, never bloat with filler variations
  const effectiveMax = totalContentTokens <= 2 ? Math.min(max, 2) : totalContentTokens <= 4 ? Math.min(max, 3) : max;

  const rotatedPool = pool.length > 0 && offset > 0
    ? [...pool.slice(offset % pool.length), ...pool.slice(0, offset % pool.length)]
    : pool;

  // Pass 1: maximize style diversity (at most one candidate per style first)
  const selected = [];
  const usedStyles = new Set();
  for (const item of rotatedPool) {
    if (selected.length >= effectiveMax) break;
    if (usedStyles.has(item.style)) continue;
    if (selected.some((prev) => tokenOverlap(item.core, prev.core) >= 0.62)) continue;
    selected.push({ text: item.text, style: item.style, core: item.core });
    usedStyles.add(item.style);
  }

  // Pass 2: fill remaining slots with distinct non-overlapping candidates
  for (const item of rotatedPool) {
    if (selected.length >= effectiveMax) break;
    if (selected.some((s) => s.text === item.text)) continue;
    if (selected.some((prev) => tokenOverlap(item.core, prev.core) >= 0.62)) continue;
    selected.push({ text: item.text, style: item.style, core: item.core });
  }

  // Fallback top-up if overlap filter was too strict for shorter entries
  if (selected.length < Math.min(effectiveMax, 3)) {
    for (const item of pool) {
      if (selected.length >= effectiveMax) break;
      if (selected.some((s) => s.text === item.text)) continue;
      if (selected.some((prev) => tokenOverlap(item.core, prev.core) >= 0.72)) continue;
      selected.push({ text: item.text, style: item.style, core: item.core });
    }
  }

  return {
    titles: selected.map(({ text, style }) => ({ text, style })),
    totalPool: pool.length,
  };
}
