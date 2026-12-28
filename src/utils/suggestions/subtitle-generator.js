// Deterministic rule-based subtitle suggestion builder.
// Complements the title by highlighting secondary themes and informative sentences.

import { isStopword } from './stopwords.js';
import { stemSimpleKey, tokenizeText } from './text-extractor.js';

function getCoreSet(text) {
  return new Set(
    tokenizeText(text)
      .filter((t) => !t.isGibberish && !isStopword(t.norm))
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

function trimSentenceCleanly(text, maxWords = 14) {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/^[,\s:;—–-]+|[\s,;—–-]+$/g, '')
    .trim();
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length <= maxWords) return cleaned;
  return words.slice(0, maxWords).join(' ').replace(/[,:;—–-]+$/, '') + '...';
}

function joinCommaList(items, isTeluguPrimary) {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) {
    return isTeluguPrimary ? `${items[0]} మరియు ${items[1]}` : `${items[0]} and ${items[1]}`;
  }
  const head = items.slice(0, -1).join(', ');
  return isTeluguPrimary ? `${head}, మరియు ${items[items.length - 1]}` : `${head}, and ${items[items.length - 1]}`;
}

/**
 * Generate 0-3 concise, deterministic subtitles that complement the active or top title.
 */
export function generateSubtitleSuggestions(
  extracted,
  analysis,
  titles,
  { existingTitle = '', max = 3, offset = 0 } = {}
) {
  const { sentences = [], scriptProfile = {} } = extracted;
  const { keywords = [], phrases = [], totalContentTokens = 0 } = analysis;

  if (sentences.length === 0 || totalContentTokens < 3) {
    return { subtitles: [], totalPool: 0 };
  }

  const primaryTitleText = existingTitle.trim() || titles[0]?.text || '';
  const titleCore = getCoreSet(primaryTitleText);
  const isTeluguPrimary = scriptProfile.primaryMode === 'telugu';

  const pool = [];
  const seen = new Set();

  function pushSub(rawText, style, priority) {
    const text = String(rawText || '')
      .replace(/\s+/g, ' ')
      .replace(/^[,:;—–\-\s]+|[\s,;—–-]+$/g, '')
      .trim();
    if (!text || text.length < 4 || text.length > 120) return;
    const key = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
    if (!key || seen.has(key)) return;
    const core = getCoreSet(text);
    if (core.size === 0) return;
    // Do not repeat the title verbatim or near-verbatim
    if (titleCore.size > 0 && overlapRatio(core, titleCore) >= 0.85 && core.size <= titleCore.size + 1) {
      return;
    }
    seen.add(key);
    pool.push({ text, style, core, priority });
  }

  // 1) Secondary themes summary (2 to 4 phrases/keywords NOT already dominating the title)
  const secondaryItems = [];
  const usedSecCore = new Set(titleCore);

  for (const ph of phrases) {
    if (secondaryItems.length >= 4) break;
    const phCore = getCoreSet(ph.display);
    if (phCore.size === 0 || overlapRatio(phCore, usedSecCore) >= 0.5) continue;
    secondaryItems.push(ph.display);
    for (const t of phCore) usedSecCore.add(t);
  }
  if (secondaryItems.length < 3) {
    for (const kw of keywords) {
      if (secondaryItems.length >= 4) break;
      if (usedSecCore.has(kw.key)) continue;
      secondaryItems.push(kw.display);
      usedSecCore.add(kw.key);
    }
  }

  if (secondaryItems.length >= 2) {
    pushSub(joinCommaList(secondaryItems.slice(0, 3), isTeluguPrimary), 'summary', 98);
    if (secondaryItems.length >= 4) {
      pushSub(joinCommaList(secondaryItems.slice(1, 4), isTeluguPrimary), 'themes', 84);
    }
  }

  // 2) Most informative concise sentence distinct from the title
  const rankedSentences = sentences
    .map((sent) => {
      const validTokens = sent.tokens.filter((t) => !t.isGibberish);
      if (validTokens.length < 4 || validTokens.length > 22) return null;
      if (sent.tokens.some((t) => t.isGibberish)) return null;
      const core = getCoreSet(sent.text);
      const nonTitleCount = [...core].filter((t) => !titleCore.has(t)).length;
      if (nonTitleCount < 2) return null;
      const lenFit = validTokens.length >= 5 && validTokens.length <= 13 ? 1.2 : 0.4;
      const score = nonTitleCount * 1.1 + lenFit + (sent.isClosing ? 0.35 : 0) + (sent.isQuestion ? 0.15 : 0);
      return { sent, core, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.sent.lineIndex - b.sent.lineIndex);

  for (const item of rankedSentences.slice(0, 3)) {
    const trimmed = trimSentenceCleanly(item.sent.text, 14);
    pushSub(trimmed, 'excerpt', 88);
  }

  // 3) Compact two-thread pair when multiple secondary items exist
  if (secondaryItems.length >= 2 && totalContentTokens >= 6) {
    const pairText = isTeluguPrimary
      ? `${secondaryItems[0]} — ${secondaryItems[1]}`
      : `${secondaryItems[0]} · ${secondaryItems[1]}`;
    pushSub(pairText, 'minimal', 74);
  }

  pool.sort((a, b) => b.priority - a.priority || a.text.localeCompare(b.text));

  const effectiveMax = totalContentTokens < 6 ? Math.min(max, 1) : max;
  const rotatedPool = pool.length > 0 && offset > 0
    ? [...pool.slice(offset % pool.length), ...pool.slice(0, offset % pool.length)]
    : pool;

  const selected = [];
  for (const item of rotatedPool) {
    if (selected.length >= effectiveMax) break;
    if (selected.some((prev) => overlapRatio(item.core, prev.core) >= 0.7)) continue;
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
