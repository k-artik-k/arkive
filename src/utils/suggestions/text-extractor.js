// Pure text extraction & normalization for HTML, Markdown, emoji, Telugu, and Tenglish entries.
// Keeps Unicode combining marks (\p{M}) intact so Telugu matras/ottulu are never broken.

import { KNOWN_DISPLAY_CASE } from './stopwords.js';

const MAX_INPUT_CHARS = 12000;
const HEAD_SLICE_CHARS = 8000;
const TAIL_SLICE_CHARS = 4000;

const TELUGU_CHAR_RE = /[\u0C00-\u0C7F]/;
const LATIN_WORD_RE = /^[a-z]+$/;
const UNICODE_TOKEN_RE = /[\p{L}\p{M}\p{N}]+(?:['’.-][\p{L}\p{M}\p{N}]+)*/gu;
const EMOJI_RE = /[\p{Extended_Pictographic}\uFE0F\u200D]+/gu;
const DATE_LINE_RE =
  /^(?:\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+,?\s+\d{4}|[A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})$/i;
const ORDINAL_RE = /^\d{1,2}(?:st|nd|rd|th)$/i;
const PURE_NUMBER_RE = /^\d+$/;

const HTML_ENTITY_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

function decodeEntities(str) {
  return str.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/gi, (m) => HTML_ENTITY_MAP[m.toLowerCase()] || ' ');
}

function boundInputLength(raw) {
  const text = String(raw || '');
  if (text.length <= MAX_INPUT_CHARS) {
    return { text, truncated: false };
  }
  const head = text.slice(0, HEAD_SLICE_CHARS);
  const headCut = Math.max(head.lastIndexOf('\n'), head.lastIndexOf(' '));
  const tail = text.slice(text.length - TAIL_SLICE_CHARS);
  const tailCut = tail.indexOf('\n');
  const safeHead = headCut > HEAD_SLICE_CHARS * 0.7 ? head.slice(0, headCut) : head;
  const safeTail = tailCut >= 0 && tailCut < TAIL_SLICE_CHARS * 0.3 ? tail.slice(tailCut + 1) : tail;
  return { text: `${safeHead}\n${safeTail}`, truncated: true };
}

/**
 * Strip HTML/TipTap tags, Markdown punctuation, URLs, and emojis into clean lines.
 */
export function extractReadableText(rawInput) {
  const { text: bounded, truncated } = boundInputLength(rawInput);
  if (!bounded.trim()) {
    return { lines: [], paragraphs: [], sentences: [], truncated: false, scriptProfile: { hasTeluguScript: false, hasLatin: false, primaryMode: 'empty' } };
  }

  let s = bounded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<audio[\s\S]*?<\/audio>/gi, ' ')
    .replace(/<img[^>]*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr|pre)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  s = decodeEntities(s);

  // Strip fenced code blocks and markdown decorations
  s = s
    .replace(/```[\s\S]*?```/g, '\n')
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?]]/g, (_, target, alias) => alias || target)
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(EMOJI_RE, ' ');

  const rawLines = s.replace(/\r\n/g, '\n').split('\n');
  const lines = [];

  for (const rawLine of rawLines) {
    let cleaned = rawLine
      .replace(/^\s*#{1,6}\s+/, '')
      .replace(/^\s*>\s*/, '')
      .replace(/^\s*(?:[-*+]|\d+\.)\s+\[[ xX]]\s+/, '')
      .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
      .replace(/\s+/g, ' ')
      .replace(/,{2,}/g, ' ')
      .replace(/\.{3,}/g, '. ')
      .replace(/…+/g, '. ')
      .trim();

    if (!cleaned) continue;
    // Skip bare date header lines like "17th December 2026"
    const bareDateCheck = cleaned.replace(/[.,:;-]+$/, '').trim();
    if (DATE_LINE_RE.test(bareDateCheck)) continue;
    // Skip lines that contain no letters or digits
    if (!/[\p{L}\p{N}]/u.test(cleaned)) continue;

    lines.push(cleaned);
  }

  const paragraphs = [];
  let currentPara = [];
  for (const rawLine of rawLines) {
    const trimmed = rawLine
      .replace(/^\s*#{1,6}\s+/, '')
      .replace(/^\s*>\s*/, '')
      .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]]\s+)?/, '')
      .replace(/\s+/g, ' ')
      .replace(/,{2,}/g, ' ')
      .trim();
    if (!trimmed) {
      if (currentPara.length) {
        paragraphs.push(currentPara.join(' '));
        currentPara = [];
      }
      continue;
    }
    const bareDateCheck = trimmed.replace(/[.,:;-]+$/, '').trim();
    if (DATE_LINE_RE.test(bareDateCheck)) continue;
    if (!/[\p{L}\p{N}]/u.test(trimmed)) continue;
    currentPara.push(trimmed);
  }
  if (currentPara.length) paragraphs.push(currentPara.join(' '));

  const sentences = [];
  lines.forEach((line, lineIndex) => {
    const normalizedLine = line.replace(/[!?]{2,}/g, (m) => m[0]);
    const chunks = normalizedLine
      .split(/(?<=[.?!।])\s+/)
      .map((part) => part.trim())
      .filter(Boolean);

    chunks.forEach((chunk, chunkIndex) => {
      const cleanedChunk = chunk
        .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
        .replace(/^\s*[-–—,:]+\s*|\s*[,:;]+\s*$/g, '')
        .trim();
      if (!cleanedChunk || !/[\p{L}\p{N}]/u.test(cleanedChunk)) return;
      const isQuestion = chunk.trim().endsWith('?');
      const isDialogue = /["“”].+["“”]/.test(chunk);
      const tokens = tokenizeText(cleanedChunk);
      if (tokens.length === 0) return;

      sentences.push({
        text: cleanedChunk,
        tokens,
        lineIndex,
        isFirstInLine: chunkIndex === 0,
        isOpening: lineIndex <= 1,
        isClosing: lineIndex >= Math.max(0, lines.length - 2),
        isQuestion,
        isDialogue,
      });
    });
  });

  const allTokens = sentences.flatMap((sent) => sent.tokens);
  let teluguCount = 0;
  let latinCount = 0;
  for (const tok of allTokens) {
    if (TELUGU_CHAR_RE.test(tok.raw)) teluguCount += 1;
    else if (/[a-zA-Z]/.test(tok.raw)) latinCount += 1;
  }
  const primaryMode =
    teluguCount > 0 && latinCount > 0
      ? 'mixed'
      : teluguCount > 0
        ? 'telugu'
        : latinCount > 0
          ? 'latin'
          : 'empty';

  return {
    lines,
    paragraphs,
    sentences,
    truncated,
    scriptProfile: {
      hasTeluguScript: teluguCount > 0,
      hasLatin: latinCount > 0,
      teluguCount,
      latinCount,
      primaryMode,
    },
  };
}

/**
 * Collapse elongated expressive Latin spellings (e.g. "chalaaaaaaaaa" -> "chala").
 * Never alters Telugu Unicode characters.
 */
export function collapseStretchedLetters(word) {
  if (!word || TELUGU_CHAR_RE.test(word)) return word;
  return word.replace(/([a-zA-Z])\1{2,}/g, '$1');
}

/**
 * Detect random keyboard-smash tokens in pure ASCII words (e.g. "oiarhghorhu", "sdiughoearhgozhg").
 */
export function isGibberishToken(normalized) {
  if (!normalized || TELUGU_CHAR_RE.test(normalized)) return false;
  if (!LATIN_WORD_RE.test(normalized)) return false;
  if (normalized.length <= 4) return false;
  // Five or more consecutive consonants is almost always keyboard smash
  if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(normalized)) return true;
  if (normalized.length >= 11) {
    const vowels = (normalized.match(/[aeiouy]/g) || []).length;
    const ratio = vowels / normalized.length;
    if (ratio < 0.2 || ratio > 0.72) return true;
    // Unusually noisy alternating vowel/consonant strings typical of smash typing
    if (normalized.length >= 13 && /(?:gh|rg|zg|hr|jh|kh){2,}/.test(normalized)) return true;
  }
  // Very odd ending or internal mash clusters
  if (normalized.length >= 8 && /(?:hg|jh|zf|xz|qx|vx|wq|zh|ghg|rgh|hrg|rgn|rhu|ggr|oia|aue|aeu|eou)/.test(normalized)) {
    return true;
  }
  return false;
}

export function isDateOrOrdinalToken(normalized) {
  if (!normalized) return false;
  if (ORDINAL_RE.test(normalized)) return true;
  if (/^(?:19|20)\d{2}$/.test(normalized)) return true;
  return false;
}

/**
 * Tokenize readable text while preserving Telugu script and combining vowel marks.
 */
export function tokenizeText(text) {
  const matches = String(text || '').match(UNICODE_TOKEN_RE) || [];
  const tokens = [];

  for (let i = 0; i < matches.length; i++) {
    const raw = matches[i];
    const hasTelugu = TELUGU_CHAR_RE.test(raw);
    const cleaned = hasTelugu
      ? raw.replace(/^['’.-]+|['’.-]+$/g, '')
      : collapseStretchedLetters(raw.replace(/^['’.-]+|['’.-]+$/g, ''));

    if (!cleaned) continue;
    const norm = hasTelugu ? cleaned : cleaned.toLowerCase();
    const isNumber = PURE_NUMBER_RE.test(norm);
    const isGibberish = !hasTelugu && !isNumber && isGibberishToken(norm);

    // Strip very short noise like single letters unless Telugu or digit in phrase
    tokens.push({
      raw: cleaned,
      norm,
      hasTelugu,
      isNumber,
      isGibberish,
      isCapitalized: !hasTelugu && /^[A-Z][a-zA-Z]/.test(cleaned),
      index: i,
    });
  }

  return tokens;
}

export function stemSimpleKey(norm) {
  if (!norm || TELUGU_CHAR_RE.test(norm) || norm.length <= 4) return norm;
  if (norm.endsWith('ies') && norm.length > 5) return `${norm.slice(0, -3)}y`;
  if (norm.endsWith('es') && norm.length > 5 && /(?:sh|ch|ss|x|z)es$/.test(norm)) {
    return norm.slice(0, -2);
  }
  if (norm.endsWith('s') && !norm.endsWith('ss') && !norm.endsWith('is') && !norm.endsWith('us')) {
    return norm.slice(0, -1);
  }
  return norm;
}

export function normalizeDisplayToken(raw) {
  if (!raw) return '';
  if (TELUGU_CHAR_RE.test(raw)) return raw;
  const collapsed = collapseStretchedLetters(raw);
  const lower = collapsed.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(KNOWN_DISPLAY_CASE, lower)) {
    return KNOWN_DISPLAY_CASE[lower];
  }
  // Preserve version strings like v5.1.1 or bike codes like cb350
  if (/^v\d+(?:\.\d+)+$/i.test(collapsed)) return lower;
  if (/^[a-z]{1,3}\d{2,4}$/i.test(collapsed)) return collapsed.toUpperCase();
  // Preserve mixed-case brands like arKive
  if (/[a-z][A-Z]/.test(collapsed)) return collapsed;
  return collapsed.charAt(0).toUpperCase() + collapsed.slice(1).toLowerCase();
}
