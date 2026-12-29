// Deterministic keyword, natural-span, and sentence-centrality extraction
// across English, Telugu script, and romanized Telugu (Tenglish).

import {
  isSpanConnector,
  isStopword,
  isWeakTitleHead,
  MOOD_TONE_WORDS,
  TIME_OF_DAY_TERMS,
} from './stopwords.js';
import { isDateOrOrdinalToken, normalizeDisplayToken, stemSimpleKey } from './text-extractor.js';

function isMeaningfulContentToken(tok) {
  if (!tok || tok.isGibberish || tok.isNumber || tok.isContraction) return false;
  if (isDateOrOrdinalToken(tok.norm)) return false;
  if (isStopword(tok.norm)) return false;
  if (!tok.hasTelugu && tok.norm.length < 3) return false;
  if (tok.hasTelugu && tok.norm.length < 2) return false;
  return true;
}

function isQualifierToken(tok) {
  if (!tok || tok.isGibberish || tok.isContraction) return false;
  if (/^(?:[1-9]\d{0,3}|\d+k|v\d+(?:\.\d+)*|\d{1,3}(?:st|nd|rd|th))$/i.test(tok.norm)) {
    return true;
  }
  if (/^\d+(?:km|kms|min|mins|hr|hrs|am|pm)$/i.test(tok.norm)) return true;
  return false;
}

function isValidPhraseEdge(tok) {
  if (!tok || tok.isGibberish || tok.isNumber || tok.isContraction) return false;
  if (isDateOrOrdinalToken(tok.norm)) return false;
  if (isStopword(tok.norm)) return false;
  if (isSpanConnector(tok.norm)) return false;
  if (isWeakTitleHead(tok.norm)) return false;
  if (!tok.hasTelugu && tok.norm.length < 3) return false;
  if (tok.hasTelugu && tok.norm.length < 2) return false;
  return true;
}

function isLikelyVerbOrAdverb(tok) {
  if (!tok || tok.hasTelugu) return false;
  const n = tok.norm;
  if (/^[a-z]{5,}ly$/.test(n)) return true;
  if (/^(?:re|un|mis)?[a-z]{3,}ed$/.test(n) && !/^(?:bed|red|wed|sled|shed|hundred|sacred|wicked|beloved|naked)$/.test(n)) {
    return true;
  }
  return false;
}

function isLikelyAdjective(tok) {
  if (!tok || tok.hasTelugu) return false;
  return /^[a-z]{4,}(?:ous|ful|less|ive|ble|ish|ary|ory)$/.test(tok.norm);
}

function cleanDisplayWord(tok, indexInSpan, prevTok) {
  if (tok.isNumber) return tok.raw;
  if (tok.hasTelugu) return tok.raw;
  const lower = tok.norm;
  if (indexInSpan > 0 && isSpanConnector(lower) && lower.length <= 3) {
    return lower;
  }
  if (lower === 'day' && prevTok === null) return 'Day';
  return normalizeDisplayToken(tok.raw);
}

function formatSpanDisplay(spanTokens) {
  const parts = [];
  for (let i = 0; i < spanTokens.length; i++) {
    const tok = spanTokens[i];
    const next = i + 1 < spanTokens.length ? spanTokens[i + 1] : null;
    if (i > 0 && tok.norm === 'day' && next?.isNumber) {
      parts.push('Day');
      continue;
    }
    // Chicago/AP-style title case: keep <= 3-letter connectors lowercase mid-title,
    // capitalize 4+ letter prepositions (e.g. "Along", "Before", "Near", "After").
    if (i > 0 && isSpanConnector(tok.norm) && tok.norm.length <= 3) {
      parts.push(tok.norm);
      continue;
    }
    parts.push(cleanDisplayWord(tok, i, i > 0 ? spanTokens[i - 1] : null));
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function isCleanTeluguEdge(tok) {
  if (!tok?.hasTelugu) return true;
  // Avoid Telugu genitive fragments ending in "ాల" (e.g. "పుస్తకాల" = "of books") as standalone edge
  if (tok.norm.length >= 5 && tok.norm.endsWith('ాల')) return false;
  return true;
}

/**
 * Extract ranked single keywords, clean noun phrases, natural spans (preserving prepositions),
 * observed same-clause tone/time pairs, and ranked central sentences.
 */
export function extractKeywordsAndPhrases(extracted) {
  const { sentences = [] } = extracted;
  const keywordStats = new Map();
  const phraseStats = new Map();
  const spanStats = new Map();
  const observedTimeWords = new Map();
  const observedToneWords = new Map();
  const clausePairs = [];

  let totalContentTokens = 0;

  for (const sent of sentences) {
    const tokens = sent.tokens;
    const sentTime = [];
    const sentTone = [];

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.isGibberish || tok.isContraction) continue;

      if (TIME_OF_DAY_TERMS.has(tok.norm)) {
        observedTimeWords.set(tok.norm, (observedTimeWords.get(tok.norm) || 0) + 1);
        sentTime.push({ word: tok.norm, index: i, hasTelugu: tok.hasTelugu });
      }
      if (MOOD_TONE_WORDS.has(tok.norm)) {
        observedToneWords.set(tok.norm, (observedToneWords.get(tok.norm) || 0) + 1);
        sentTone.push({ word: tok.norm, index: i, hasTelugu: tok.hasTelugu });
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
        isWeakHead: isWeakTitleHead(tok.norm),
        isVerbLike: isLikelyVerbOrAdverb(tok),
        isAdjLike: isLikelyAdjective(tok),
      };
      existing.count += 1;
      // Prefer shorter uninflected Telugu surface form when clustering variants
      if (tok.hasTelugu && tok.raw.length < existing.display.length && isCleanTeluguEdge(tok)) {
        existing.display = tok.raw;
        existing.norm = tok.norm;
      }
      if (tok.isCapitalized && i > 0) {
        existing.capHits += 1;
        existing.display =
          tok.raw.length >= 2 && tok.raw.toUpperCase() === tok.raw
            ? normalizeDisplayToken(tok.raw)
            : normalizeDisplayToken(tok.raw);
      }
      if (sent.isOpening) existing.inOpening = true;
      if (sent.isClosing) existing.inClosing = true;
      keywordStats.set(key, existing);
    }

    // Record tightly grounded same-sentence adjective+time pairs (distance <= 2 tokens)
    for (const tn of sentTone) {
      for (const tm of sentTime) {
        if (!tn.hasTelugu && !tm.hasTelugu && tn.index < tm.index && tm.index - tn.index <= 2) {
          clausePairs.push({
            tone: tn.word,
            time: tm.word,
            text: `A ${normalizeDisplayToken(tn.word)} ${normalizeDisplayToken(tm.word)}`,
            lineIndex: sent.lineIndex,
          });
        }
      }
    }

    // Contiguous 2-word and 3-word clean noun phrases (for minimal titles & anchoring)
    for (let i = 0; i < tokens.length - 1; i++) {
      const t0 = tokens[i];
      const t1 = tokens[i + 1];
      if (!isMeaningfulContentToken(t0) || isWeakTitleHead(t0.norm) && !MOOD_TONE_WORDS.has(t0.norm)) continue;
      if (t0.hasTelugu && !isCleanTeluguEdge(t0) && !t1.hasTelugu) continue;

      const t1Valid = isMeaningfulContentToken(t1) || isQualifierToken(t1);
      if (!t1Valid) continue;
      if (isMeaningfulContentToken(t1) && isWeakTitleHead(t1.norm)) continue;
      if (t1.isNumber && /^(?:min|mins|hr|hrs|am|pm|sec|secs)$/i.test(t0.norm)) continue;
      if (t1.hasTelugu && !isCleanTeluguEdge(t1)) continue;
      if (stemSimpleKey(t0.norm) === stemSimpleKey(t1.norm)) continue;
      // Avoid mixing raw Telugu + English random adjacency as a single minimal noun phrase
      if (t0.hasTelugu !== t1.hasTelugu) continue;
      // Avoid weak past-tense verb leading/trailing
      if (isLikelyVerbOrAdverb(t1)) continue;
      // Avoid stacking two adjectives without their noun (e.g. "Gorgeous Spontaneous")
      if (isLikelyAdjective(t0) && isLikelyAdjective(t1)) continue;
      // Avoid cutting off a strong compound noun right in the middle (e.g. "Evening Guitar" before "Practice", "Evening Tenneti" before "Park", "Three-Hour Group" before "Meeting")
      const nextAfterPair = i + 2 < tokens.length ? tokens[i + 2] : null;
      const followedByNounHead =
        nextAfterPair &&
        !nextAfterPair.hasTelugu &&
        !t0.hasTelugu &&
        isValidPhraseEdge(nextAfterPair) &&
        !isLikelyVerbOrAdverb(nextAfterPair) &&
        !isLikelyAdjective(nextAfterPair) &&
        (TIME_OF_DAY_TERMS.has(t0.norm) || /-/.test(t0.raw) || isLikelyAdjective(t0));
      if (followedByNounHead) continue;

      const bigram = [t0, t1];
      const bKey = bigram.map((t) => stemSimpleKey(t.norm)).join(' ');
      const entry2 = phraseStats.get(bKey) || {
        key: bKey,
        tokens: bigram.map((t) => stemSimpleKey(t.norm)),
        display: formatSpanDisplay(bigram),
        hasTelugu: bigram.some((t) => t.hasTelugu),
        count: 0,
        wordCount: 2,
        inOpening: false,
        inClosing: false,
        firstLine: sent.lineIndex,
        hasEntity: bigram.some((t, idx) => t.isCapitalized && i + idx > 0),
        hasVerbLike: bigram.some(isLikelyVerbOrAdverb),
      };
      entry2.count += 1;
      if (sent.isOpening) entry2.inOpening = true;
      if (sent.isClosing) entry2.inClosing = true;
      phraseStats.set(bKey, entry2);
    }

    // Natural 3-to-5 word spans preserving real internal prepositions/articles from the entry
    for (let start = 0; start < tokens.length; start++) {
      const first = tokens[start];
      if (!isValidPhraseEdge(first) && !(first.norm && MOOD_TONE_WORDS.has(first.norm))) continue;
      if (first.hasTelugu) continue; // Keep Telugu spans clean via clause/bigram extraction
      if (isLikelyVerbOrAdverb(first)) continue;

      for (let len = 3; len <= 5; len++) {
        const end = start + len - 1;
        if (end >= tokens.length) break;
        const last = tokens[end];
        if (!isValidPhraseEdge(last) && !isQualifierToken(last)) continue;
        if (isLikelyVerbOrAdverb(last)) continue;
        if (last.isNumber && /^(?:min|mins|hr|hrs|am|pm)$/i.test(tokens[end - 1].norm)) continue;
        // Don't stop right before a concrete noun that completes a compound ("Debugging the Router" -> "Debugging the Router Firmware")
        const afterEnd = end + 1 < tokens.length ? tokens[end + 1] : null;
        if (
          afterEnd &&
          isValidPhraseEdge(afterEnd) &&
          !afterEnd.hasTelugu &&
          !isLikelyVerbOrAdverb(afterEnd) &&
          !isLikelyAdjective(afterEnd) &&
          len < 5
        ) {
          continue;
        }

        const slice = tokens.slice(start, end + 1);
        if (slice.some((t) => t.isGibberish || t.isContraction || t.hasTelugu)) break;
        // Require at least 2 strong content words and at most 2 connectors inside
        const connectorCount = slice.filter((t, idx) => idx > 0 && idx < slice.length - 1 && isSpanConnector(t.norm)).length;
        const contentTokens = slice.filter(isMeaningfulContentToken);
        const meaningfulEdges = slice.filter((t, idx) => (idx === 0 || idx === slice.length - 1) && (isMeaningfulContentToken(t) || isQualifierToken(t)));
        if (contentTokens.length < 2 || meaningfulEdges.length < 2) continue;
        // Only treat as a natural span if it has a real preposition/article connector OR is a crisp 3-word noun compound
        const hasRealConnector = connectorCount >= 1 && connectorCount <= 2;
        if (!hasRealConnector && len > 3) continue;
        if (!hasRealConnector && slice.some(isLikelyVerbOrAdverb)) continue;
        // Avoid trailing "and" or double adjacent connectors except "by the", "along the", "at a", "of the", "in the", "on the", "near the", "for the", "to the", "after a"
        let awkward = false;
        for (let k = 1; k < slice.length - 1; k++) {
          if (slice[k].norm === 'and' && len === 3 && !isValidPhraseEdge(slice[0])) awkward = true;
          if (isSpanConnector(slice[k].norm) && isSpanConnector(slice[k + 1].norm)) {
            const pair = `${slice[k].norm} ${slice[k + 1].norm}`;
            if (!/^(?:of|in|on|at|by|near|along|after|before|from|for|with|into|through|during|under|over) (?:the|a|an)$/.test(pair)) {
              awkward = true;
            }
          }
          if (!isSpanConnector(slice[k].norm) && !isMeaningfulContentToken(slice[k]) && !isQualifierToken(slice[k])) {
            awkward = true;
          }
        }
        if (awkward) continue;
        // Avoid spans containing weak verb/filler words inside
        if (slice.some((t) => isStopword(t.norm) && !isSpanConnector(t.norm))) continue;
        if (new Set(contentTokens.map((t) => stemSimpleKey(t.norm))).size < 2) continue;

        const key = slice.map((t) => stemSimpleKey(t.norm)).join(' ');
        const display = formatSpanDisplay(slice);
        if (display.length > 48) continue;

        const sp = spanStats.get(key) || {
          key,
          tokens: slice.map((t) => stemSimpleKey(t.norm)),
          contentKeys: contentTokens.map((t) => stemSimpleKey(t.norm)),
          display,
          hasConnector: hasRealConnector,
          count: 0,
          wordCount: len,
          inOpening: false,
          inClosing: false,
          firstLine: sent.lineIndex,
          hasEntity: slice.some((t, idx) => t.isCapitalized && start + idx > 0),
          startsWithGerund: /^[a-z]{4,}ing$/.test(first.norm),
        };
        sp.count += 1;
        if (sent.isOpening) sp.inOpening = true;
        if (sent.isClosing) sp.inClosing = true;
        spanStats.set(key, sp);
      }
    }
  }

  // Score keywords deterministically (rewarding concrete nouns/entities, penalizing verbs/weak heads)
  const keywords = [...keywordStats.values()].map((kw) => {
    const freqScore = Math.log1p(kw.count) * 1.5;
    const lenBoost = kw.hasTelugu ? 0.55 : kw.norm.length >= 6 ? 0.35 : kw.norm.length >= 4 ? 0.15 : 0;
    const posBoost = (kw.inOpening ? 0.3 : 0) + (kw.inClosing ? 0.2 : 0);
    const entityBoost = Math.min(0.75, kw.capHits * 0.35);
    const timePenalty = TIME_OF_DAY_TERMS.has(kw.norm) ? -0.45 : 0;
    const weakPenalty = kw.isWeakHead ? -0.9 : 0;
    const verbPenalty = kw.isVerbLike ? -0.75 : 0;
    const teluguObliquePenalty = kw.hasTelugu && !isCleanTeluguEdge(kw) ? -0.6 : 0;
    kw.score = freqScore + lenBoost + posBoost + entityBoost + timePenalty + weakPenalty + verbPenalty + teluguObliquePenalty;
    return kw;
  });
  keywords.sort((a, b) => b.score - a.score || a.firstLine - b.firstLine || a.key.localeCompare(b.key));

  const kwScoreMap = new Map(keywords.map((k) => [k.key, k.score]));

  // Score 2-word noun phrases
  const phrases = [...phraseStats.values()].map((ph) => {
    const memberScore = ph.tokens.reduce((acc, tk) => acc + (kwScoreMap.get(tk) || 0.35), 0) / ph.tokens.length;
    const repeatBoost = Math.log1p(ph.count) * 0.75;
    const posBoost = (ph.inOpening ? 0.25 : 0) + (ph.inClosing ? 0.15 : 0);
    const entityBoost = ph.hasEntity ? 0.45 : 0;
    const verbPenalty = ph.hasVerbLike ? -0.65 : 0;
    ph.score = memberScore + repeatBoost + 0.55 + posBoost + entityBoost + verbPenalty;
    return ph;
  });
  phrases.sort((a, b) => b.score - a.score || a.firstLine - b.firstLine || a.key.localeCompare(b.key));

  // Score natural prepositional/action spans
  const spans = [...spanStats.values()].map((sp) => {
    const memberScore =
      sp.contentKeys.reduce((acc, tk) => acc + (kwScoreMap.get(tk) || 0.3), 0) / sp.contentKeys.length;
    const connectorBoost = sp.hasConnector ? 0.65 : 0.2;
    const gerundBoost = sp.startsWithGerund ? 0.35 : 0;
    const entityBoost = sp.hasEntity ? 0.4 : 0;
    const lenFit = sp.wordCount === 3 || sp.wordCount === 4 ? 0.3 : 0.1;
    const repeatBoost = Math.log1p(sp.count) * 0.5;
    sp.score = memberScore + connectorBoost + gerundBoost + entityBoost + lenFit + repeatBoost;
    return sp;
  });
  spans.sort((a, b) => b.score - a.score || a.firstLine - b.firstLine || a.key.localeCompare(b.key));

  // Score sentences for centrality & readability (used by both reflective titles and clean subtitles)
  const rankedSentences = sentences
    .map((sent) => {
      if (sent.tokens.some((t) => t.isGibberish)) return null;
      const validTokens = sent.tokens.filter((t) => !t.isGibberish);
      if (validTokens.length < 4) return null;
      const uniqueContent = new Set(
        validTokens.filter(isMeaningfulContentToken).map((t) => stemSimpleKey(t.norm))
      );
      if (uniqueContent.size < 2) return null;
      const infoSum = [...uniqueContent].reduce((sum, k) => sum + Math.max(0.2, kwScoreMap.get(k) || 0.2), 0);
      const density = infoSum / Math.sqrt(validTokens.length);
      const lengthBonus = validTokens.length >= 6 && validTokens.length <= 16 ? 0.85 : validTokens.length <= 22 ? 0.35 : -0.35;
      const closingBonus = sent.isClosing ? 0.35 : 0;
      const questionBonus = sent.isQuestion ? 0.25 : 0;
      const score = density + lengthBonus + closingBonus + questionBonus;
      return { sent, uniqueContent, wordCount: validTokens.length, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.sent.lineIndex - b.sent.lineIndex);

  const timeWords = [...observedTimeWords.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word);

  const toneWords = [...observedToneWords.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([word]) => word);

  return {
    keywords,
    phrases,
    spans,
    clausePairs,
    rankedSentences,
    timeWords,
    toneWords,
    totalContentTokens,
  };
}
