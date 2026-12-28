// Deterministic keyword & multi-word phrase extraction across English, Telugu, and Tenglish.

import { isStopword, MOOD_TONE_WORDS, TIME_OF_DAY_TERMS } from './stopwords.js';
import { isDateOrOrdinalToken, normalizeDisplayToken, stemSimpleKey } from './text-extractor.js';

function isMeaningfulContentToken(tok) {
  if (!tok || tok.isGibberish || tok.isNumber) return false;
  if (isDateOrOrdinalToken(tok.norm)) return false;
  if (isStopword(tok.norm)) return false;
  if (!tok.hasTelugu && tok.norm.length < 3) return false;
  if (tok.hasTelugu && tok.norm.length < 2) return false;
  return true;
}

function isQualifierToken(tok) {
  if (!tok || tok.isGibberish) return false;
  if (/^(?:1|2|3|4|5|6|7|8|9|10|20k|35|59|338|350|v\d+(?:\.\d+)*|\d{1,3}(?:st|nd|rd|th)?)$/i.test(tok.norm)) {
    return true;
  }
  if (/^\d+(?:km|kms|min|mins|hr|hrs|am|pm|k)$/i.test(tok.norm)) return true;
  return false;
}

function isValidPhrasePart(tok) {
  return isMeaningfulContentToken(tok) || isQualifierToken(tok);
}

function cleanPhraseDisplay(tokens) {
  return tokens.map((t) => (t.isNumber ? t.raw : normalizeDisplayToken(t.raw))).join(' ');
}

/**
 * Extract ranked single keywords, multi-word phrases, and observed tone/time markers.
 */
export function extractKeywordsAndPhrases(extracted) {
  const { sentences = [] } = extracted;
  const keywordStats = new Map();
  const phraseStats = new Map();
  const observedTimeWords = new Map();
  const observedToneWords = new Map();

  let totalContentTokens = 0;

  for (const sent of sentences) {
    const tokens = sent.tokens;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.isGibberish) continue;

      if (TIME_OF_DAY_TERMS.has(tok.norm)) {
        observedTimeWords.set(tok.norm, (observedTimeWords.get(tok.norm) || 0) + 1);
      }
      if (MOOD_TONE_WORDS.has(tok.norm)) {
        observedToneWords.set(tok.norm, (observedToneWords.get(tok.norm) || 0) + 1);
      }

      if (!isMeaningfulContentToken(tok)) continue;
      totalContentTokens += 1;

      const key = stemSimpleKey(tok.norm);
      const existing = keywordStats.get(key) || {
        key,
        norm: tok.norm,
        display: normalizeDisplayToken(tok.raw),
        hasTelugu: tok.hasTelugu,
        count: 0,
        score: 0,
        capHits: 0,
        inOpening: false,
        inClosing: false,
        firstLine: sent.lineIndex,
      };
      existing.count += 1;
      // Non-sentence-initial capitalization indicates a likely proper noun/name/place
      if (tok.isCapitalized && i > 0) {
        existing.capHits += 1;
        existing.display = tok.raw.length >= 2 && tok.raw.toUpperCase() === tok.raw ? normalizeDisplayToken(tok.raw) : tok.raw;
      }
      if (sent.isOpening) existing.inOpening = true;
      if (sent.isClosing) existing.inClosing = true;
      keywordStats.set(key, existing);
    }

    // Build contiguous 2-word and 3-word phrases containing meaningful words
    for (let i = 0; i < tokens.length - 1; i++) {
      const t0 = tokens[i];
      const t1 = tokens[i + 1];
      if (!isValidPhrasePart(t0) || !isValidPhrasePart(t1)) continue;
      const contentCount2 = [t0, t1].filter(isMeaningfulContentToken).length;
      if (contentCount2 < 1 || (contentCount2 === 1 && !isQualifierToken(t0) && !isQualifierToken(t1))) continue;
      // Do not start a phrase with a bare number unless followed by unit-like word
      if (t0.isNumber && !isMeaningfulContentToken(t1)) continue;
      // Avoid noisy time-only phrases like "30 mins" or "10 am"
      if (t0.isNumber && /^(?:min|mins|hr|hrs|am|pm|sec|secs)$/i.test(t1.norm)) continue;

      const bigram = [t0, t1];
      const bKey = bigram.map((t) => stemSimpleKey(t.norm)).join(' ');
      if (stemSimpleKey(t0.norm) === stemSimpleKey(t1.norm)) continue;

      const entry2 = phraseStats.get(bKey) || {
        key: bKey,
        tokens: bigram.map((t) => stemSimpleKey(t.norm)),
        display: cleanPhraseDisplay(bigram),
        hasTelugu: bigram.some((t) => t.hasTelugu),
        count: 0,
        wordCount: 2,
        inOpening: false,
        inClosing: false,
        firstLine: sent.lineIndex,
        hasEntity: bigram.some((t, idx) => t.isCapitalized && i + idx > 0),
      };
      entry2.count += 1;
      if (sent.isOpening) entry2.inOpening = true;
      if (sent.isClosing) entry2.inClosing = true;
      phraseStats.set(bKey, entry2);

      // 3-word phrase when third token continues meaningfully
      if (i + 2 < tokens.length) {
        const t2 = tokens[i + 2];
        if (!isValidPhrasePart(t2)) continue;
        const trigram = [t0, t1, t2];
        const contentCount3 = trigram.filter(isMeaningfulContentToken).length;
        if (contentCount3 < 2) continue;
        if (t0.isNumber) continue;
        const tKey = trigram.map((t) => stemSimpleKey(t.norm)).join(' ');
        if (new Set(trigram.map((t) => stemSimpleKey(t.norm))).size < 3) continue;

        const entry3 = phraseStats.get(tKey) || {
          key: tKey,
          tokens: trigram.map((t) => stemSimpleKey(t.norm)),
          display: cleanPhraseDisplay(trigram),
          hasTelugu: trigram.some((t) => t.hasTelugu),
          count: 0,
          wordCount: 3,
          inOpening: false,
          inClosing: false,
          firstLine: sent.lineIndex,
          hasEntity: trigram.some((t, idx) => t.isCapitalized && i + idx > 0),
        };
        entry3.count += 1;
        if (sent.isOpening) entry3.inOpening = true;
        if (sent.isClosing) entry3.inClosing = true;
        phraseStats.set(tKey, entry3);
      }
    }
  }

  // Score keywords deterministically
  const keywords = [...keywordStats.values()].map((kw) => {
    const freqScore = Math.log1p(kw.count) * 1.45;
    const lenBoost = kw.hasTelugu ? 0.5 : kw.norm.length >= 5 ? 0.35 : kw.norm.length >= 4 ? 0.15 : 0;
    const posBoost = (kw.inOpening ? 0.45 : 0) + (kw.inClosing ? 0.25 : 0);
    const entityBoost = Math.min(0.6, kw.capHits * 0.3);
    const timePenalty = TIME_OF_DAY_TERMS.has(kw.norm) ? -0.35 : 0;
    kw.score = freqScore + lenBoost + posBoost + entityBoost + timePenalty;
    return kw;
  });
  keywords.sort((a, b) => b.score - a.score || a.firstLine - b.firstLine || a.key.localeCompare(b.key));

  // Score phrases using component keyword scores + repetition + compactness
  const phrases = [...phraseStats.values()].map((ph) => {
    const memberScore = ph.tokens.reduce((acc, tk) => acc + (keywordStats.get(tk)?.score || 0.4), 0) / ph.wordCount;
    const repeatBoost = Math.log1p(ph.count) * 0.85;
    const lenBoost = ph.wordCount === 2 ? 0.45 : 0.3;
    const posBoost = (ph.inOpening ? 0.4 : 0) + (ph.inClosing ? 0.2 : 0);
    const entityBoost = ph.hasEntity ? 0.35 : 0;
    ph.score = memberScore + repeatBoost + lenBoost + posBoost + entityBoost;
    return ph;
  });
  phrases.sort((a, b) => b.score - a.score || a.firstLine - b.firstLine || a.key.localeCompare(b.key));

  const timeWords = [...observedTimeWords.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word);

  const toneWords = [...observedToneWords.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word);

  return {
    keywords,
    phrases,
    timeWords,
    toneWords,
    totalContentTokens,
  };
}
