// Deterministic rule-based title suggestion builder.
// Supports English, Telugu script, and mixed Telugu + English (Tenglish) without inventing facts.

import { GENERIC_TITLES, isStopword } from './stopwords.js';
import { normalizeDisplayToken, stemSimpleKey, tokenizeText } from './text-extractor.js';

function tokenOverlap(aTokens, bTokens) {
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  if (setA.size === 0 || setB.size === 0) return 0;
  let common = 0;
  for (const t of setA) {
    if (setB.has(t)) common += 1;
  }
  return common / Math.min(setA.size, setB.size);
}

function getCoreTokens(text) {
  return tokenizeText(text)
    .filter((t) => !t.isGibberish && !isStopword(t.norm))
    .map((t) => stemSimpleKey(t.norm));
}

function normalizeTitleText(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,:;!?\-–—]+|[\s.,:;!?\-–—]+$/g, '')
    .replace(/\.{2,}/g, '')
    .trim();
}

function shortenClauseToTitle(sentence, maxWords = 6) {
  if (!sentence?.text) return '';
  // Split on natural clause separators and take the most content-dense clause
  const clauses = sentence.text
    .split(/[,;—–]+|\s+-\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  let best = sentence.text;
  let bestScore = -1;
  for (const cl of clauses) {
    const toks = tokenizeText(cl).filter((t) => !t.isGibberish);
    const meaningful = toks.filter((t) => !isStopword(t.norm)).length;
    if (toks.length >= 2 && toks.length <= maxWords && meaningful >= 1) {
      const score = meaningful * 1.4 - Math.abs(toks.length - 4) * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = cl;
      }
    }
  }

  const rawWords = best.split(/\s+/).filter(Boolean);
  if (rawWords.length > maxWords) return '';
  // Reject clauses that contain gibberish tokens
  const toks = tokenizeText(best);
  if (toks.some((t) => t.isGibberish)) return '';
  const meaningfulCount = toks.filter((t) => !isStopword(t.norm)).length;
  if (meaningfulCount < 1) return '';

  const cleaned = normalizeTitleText(best);
  if (!cleaned) return '';
  if (/[\u0C00-\u0C7F]/.test(cleaned)) {
    return sentence.isQuestion ? `${cleaned}?` : cleaned;
  }

  // Title-case Latin words while preserving acronyms, mixed case, and "Day 1"
  const rawArr = cleaned.split(' ');
  const formatted = rawArr
    .map((w, idx) => {
      const bare = w.replace(/[^a-zA-Z0-9'.-]/g, '');
      if (!bare) return w;
      const lower = bare.toLowerCase();
      const followedByNumber = idx + 1 < rawArr.length && /^\d/.test(rawArr[idx + 1]);
      if (idx > 0 && isStopword(lower) && !/^(?:i)$/i.test(lower) && !(lower === 'day' && followedByNumber)) {
        return w.toLowerCase();
      }
      return normalizeDisplayToken(bare);
    })
    .join(' ');
  return sentence.isQuestion ? `${formatted}?` : formatted;
}

function isValidTitleCandidate(text) {
  const cleaned = normalizeTitleText(text);
  if (!cleaned || cleaned.length < 2 || cleaned.length > 68) return false;
  if (GENERIC_TITLES.has(cleaned.toLowerCase())) return false;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length > 8) return false;
  const core = getCoreTokens(cleaned);
  return core.length >= 1;
}

function areDistinctTopics(a, b) {
  return tokenOverlap(getCoreTokens(a), getCoreTokens(b)) < 0.45;
}

/**
 * Generate 0-5 diverse, deterministic title suggestions strictly grounded in entry text.
 */
export function generateTitleSuggestions(extracted, analysis, { max = 5, offset = 0 } = {}) {
  const { sentences = [], scriptProfile = {} } = extracted;
  const { keywords = [], phrases = [], timeWords = [], toneWords = [], totalContentTokens = 0 } = analysis;

  if (sentences.length === 0 || totalContentTokens === 0) {
    return { titles: [], totalPool: 0 };
  }

  const isTeluguPrimary = scriptProfile.primaryMode === 'telugu';
  const joinWord = isTeluguPrimary ? ' మరియు ' : ' and ';
  const pool = [];
  const seenKeys = new Set();

  function pushCandidate(rawText, style, priority) {
    const text = normalizeTitleText(rawText) + (String(rawText).trim().endsWith('?') ? '?' : '');
    if (!isValidTitleCandidate(text)) return;
    const dedupeKey = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
    if (!dedupeKey || seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    pool.push({ text, style, core: getCoreTokens(text), priority });
  }

  // 1) Minimal: strongest extracted phrase (or single keyword for very short entries)
  if (phrases.length > 0) {
    pushCandidate(phrases[0].display, 'minimal', 100);
    if (phrases.length > 1) {
      pushCandidate(phrases[1].display, 'minimal', 82);
    }
  } else if (keywords.length > 0) {
    pushCandidate(keywords[0].display, 'minimal', 100);
  }

  // 2) Concise headline clause taken directly from opening/important sentence
  const openingSentence = sentences.find((s) => s.isOpening && s.tokens.length >= 2 && s.tokens.length <= 8);
  if (openingSentence) {
    const clause = shortenClauseToTitle(openingSentence, 6);
    if (clause) pushCandidate(clause, 'concise', 92);
  }

  // 3) Descriptive: combine two distinct top concepts/phrases from the entry
  const anchors = [];
  for (const ph of phrases) {
    if (anchors.length >= 4) break;
    if (anchors.every((a) => areDistinctTopics(a.display, ph.display))) {
      anchors.push(ph);
    }
  }
  if (anchors.length < 2) {
    for (const kw of keywords) {
      if (anchors.length >= 4) break;
      if (anchors.every((a) => areDistinctTopics(a.display, kw.display))) {
        anchors.push(kw);
      }
    }
  }

  if (anchors.length >= 2) {
    pushCandidate(`${anchors[0].display}${joinWord}${anchors[1].display}`, 'descriptive', 96);
  }
  if (anchors.length >= 3) {
    pushCandidate(`${anchors[0].display}${joinWord}${anchors[2].display}`, 'descriptive', 80);
    pushCandidate(`${anchors[1].display}${joinWord}${anchors[2].display}`, 'descriptive', 76);
  }

  // 4) Reflective / time-or-tone framed (ONLY using words actually present in the entry)
  if (!isTeluguPrimary && totalContentTokens >= 6) {
    const observedTime = timeWords.find((w) => !/[\u0C00-\u0C7F]/.test(w));
    const observedTone = toneWords.find((w) => !/[\u0C00-\u0C7F]/.test(w));
    const targetPhrase = anchors[0]?.display || keywords[0]?.display || '';

    if (observedTime && targetPhrase && !targetPhrase.toLowerCase().includes(observedTime)) {
      const timeTitle = normalizeDisplayToken(observedTime);
      pushCandidate(`${targetPhrase} ${timeTitle}`, 'reflective', 74);
      if (observedTone && !targetPhrase.toLowerCase().includes(observedTone)) {
        pushCandidate(`A ${normalizeDisplayToken(observedTone)} ${timeTitle}`, 'literary', 68);
      }
    } else if (observedTone && targetPhrase && !targetPhrase.toLowerCase().includes(observedTone)) {
      pushCandidate(`${normalizeDisplayToken(observedTone)} ${targetPhrase}`, 'reflective', 70);
    }
  }

  // 5) Distinct Telugu + English natural pair (when entry is mixed and has strong Telugu anchor)
  if (scriptProfile.primaryMode === 'mixed' && anchors.length >= 2) {
    const telAnchor = keywords.find((k) => k.hasTelugu);
    const latAnchor = keywords.find((k) => !k.hasTelugu);
    if (telAnchor && latAnchor && areDistinctTopics(telAnchor.display, latAnchor.display)) {
      pushCandidate(`${latAnchor.display} — ${telAnchor.display}`, 'bilingual', 84);
    }
  }

  // 6) Question headline if the entry asks a meaningful short question
  const shortQuestion = sentences.find((s) => s.isQuestion && s.tokens.length >= 3 && s.tokens.length <= 7);
  if (shortQuestion) {
    const q = shortenClauseToTitle(shortQuestion, 7);
    if (q) pushCandidate(q, 'reflective', 72);
  }

  // 7) Fallback secondary keyword title for longer entries
  if (totalContentTokens >= 8 && keywords.length >= 3) {
    for (let i = 1; i < Math.min(keywords.length, 6); i++) {
      if (areDistinctTopics(keywords[0].display, keywords[i].display)) {
        pushCandidate(keywords[i].display, 'minimal', 62 - i);
      }
    }
  }

  // Sort deterministically by priority then pick diverse items (with deterministic offset rotation)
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
    if (selected.some((prev) => tokenOverlap(item.core, prev.core) >= 0.6)) continue;
    selected.push({ text: item.text, style: item.style, core: item.core });
    usedStyles.add(item.style);
  }

  // Pass 2: fill remaining slots with distinct non-overlapping candidates
  for (const item of rotatedPool) {
    if (selected.length >= effectiveMax) break;
    if (selected.some((s) => s.text === item.text)) continue;
    if (selected.some((prev) => tokenOverlap(item.core, prev.core) >= 0.6)) continue;
    selected.push({ text: item.text, style: item.style, core: item.core });
  }

  // If rotation skipped too many overlapping items, top up with unused distinct items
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
