// Pure local personal suggestion re-ranker (Option 1).
// Learns from the user's own accepted suggestions and saved titles/subtitles using
// online L2-regularized logistic regression + smoothed style/length priors.
// Privacy: stores ONLY anonymous 32-bit FNV-1a hashed feature weights and aggregate counts
// in localStorage — NEVER plaintext diary text, words, or sentences. Zero network/models.

import { isSpanConnector, isStopword } from './stopwords.js';
import { stemSimpleKey, tokenizeText } from './text-extractor.js';

const STORAGE_PREFIX = 'arkive_suggestion_model:';
const MODEL_VERSION = 1;
const MAX_FEATURE_KEYS = 600;
const MAX_TRAINED_IDS = 1200;
const TELUGU_RE = /[\u0C00-\u0C7F]/;

function getStorageKey(userId) {
  return `${STORAGE_PREFIX}${userId || 'local'}`;
}

/**
 * 32-bit FNV-1a hash so feature keys stay anonymous (no plaintext diary words stored).
 */
export function hashFeatureToken(str) {
  const s = String(str || '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function createEmptyModel() {
  return {
    version: MODEL_VERSION,
    updatedAt: null,
    trainedEntries: 0,
    titleAccepted: 0,
    subtitleAccepted: 0,
    titleStyleWins: {},
    titleStyleSeen: {},
    subtitleStyleWins: {},
    subtitleStyleSeen: {},
    titleLengthSum: 0,
    titleLengthCount: 0,
    subtitleLengthSum: 0,
    subtitleLengthCount: 0,
    linearTitle: {},
    linearSubtitle: {},
    biasTitle: 0,
    biasSubtitle: 0,
    trainedPostHashes: [],
  };
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function sigmoid(z) {
  const safe = clamp(z, -12, 12);
  return 1 / (1 + Math.exp(-safe));
}

function pruneWeightMap(map, maxKeys = MAX_FEATURE_KEYS) {
  if (!map || typeof map !== 'object') return {};
  const entries = Object.entries(map).filter(([, v]) => Number.isFinite(v) && Math.abs(v) > 0.002);
  if (entries.length <= maxKeys) {
    return Object.fromEntries(entries);
  }
  entries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return Object.fromEntries(entries.slice(0, maxKeys));
}

function sanitizeModelShape(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== MODEL_VERSION) {
    return createEmptyModel();
  }
  const base = createEmptyModel();
  return {
    ...base,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    trainedEntries: Math.max(0, Number(raw.trainedEntries) || 0),
    titleAccepted: Math.max(0, Number(raw.titleAccepted) || 0),
    subtitleAccepted: Math.max(0, Number(raw.subtitleAccepted) || 0),
    titleStyleWins: raw.titleStyleWins && typeof raw.titleStyleWins === 'object' ? { ...raw.titleStyleWins } : {},
    titleStyleSeen: raw.titleStyleSeen && typeof raw.titleStyleSeen === 'object' ? { ...raw.titleStyleSeen } : {},
    subtitleStyleWins: raw.subtitleStyleWins && typeof raw.subtitleStyleWins === 'object' ? { ...raw.subtitleStyleWins } : {},
    subtitleStyleSeen: raw.subtitleStyleSeen && typeof raw.subtitleStyleSeen === 'object' ? { ...raw.subtitleStyleSeen } : {},
    titleLengthSum: Math.max(0, Number(raw.titleLengthSum) || 0),
    titleLengthCount: Math.max(0, Number(raw.titleLengthCount) || 0),
    subtitleLengthSum: Math.max(0, Number(raw.subtitleLengthSum) || 0),
    subtitleLengthCount: Math.max(0, Number(raw.subtitleLengthCount) || 0),
    linearTitle: pruneWeightMap(raw.linearTitle),
    linearSubtitle: pruneWeightMap(raw.linearSubtitle),
    biasTitle: clamp(Number(raw.biasTitle) || 0, -4, 4),
    biasSubtitle: clamp(Number(raw.biasSubtitle) || 0, -4, 4),
    trainedPostHashes: Array.isArray(raw.trainedPostHashes)
      ? raw.trainedPostHashes.filter((h) => typeof h === 'string').slice(-MAX_TRAINED_IDS)
      : [],
  };
}

function wordCountOf(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Extract compact anonymous features (shape + style + hashed content stems).
 * No raw diary words leave this function.
 */
export function extractCandidateFeatures(text, style = 'unknown', kind = 'title') {
  const clean = String(text || '').trim();
  const features = {};
  if (!clean) return features;

  const wc = wordCountOf(clean);
  const tokens = tokenizeText(clean);
  const hasTelugu = tokens.some((t) => t.hasTelugu) || TELUGU_RE.test(clean);
  const hasLatin = tokens.some((t) => !t.hasTelugu && /[a-z]/i.test(t.raw));

  features[`st:${style || 'unknown'}`] = 1;

  if (kind === 'title') {
    if (wc <= 1) features['len:1w'] = 1;
    else if (wc === 2) features['len:2w'] = 1;
    else if (wc <= 4) features['len:3-4w'] = 1;
    else features['len:5pw'] = 1;

    if (tokens.some((t, i) => i > 0 && isSpanConnector(t.norm) && t.norm !== 'and')) {
      features['sh:conn'] = 1;
    }
    if (/\band\b/i.test(clean)) features['sh:and'] = 1;
    if (/[—–-]/.test(clean)) features['sh:dash'] = 1;
    if (clean.endsWith('?')) features['sh:q'] = 1;
    if (tokens.some((t) => t.isNumber || /\d/.test(t.raw))) features['sh:num'] = 1;
  } else {
    if (wc <= 7) features['len:short'] = 1;
    else if (wc <= 12) features['len:med'] = 1;
    else features['len:long'] = 1;

    if (clean.includes('·')) features['sh:dot'] = 1;
    if (/[—–]/.test(clean)) features['sh:dash'] = 1;
    if (clean.endsWith('?')) features['sh:q'] = 1;
    if (clean.endsWith('.')) features['sh:period'] = 1;
  }

  if (hasTelugu && hasLatin) features['sc:mixed'] = 1;
  else if (hasTelugu) features['sc:te'] = 1;
  else if (hasLatin) features['sc:la'] = 1;

  // Anonymous hashed unigram features (at most 10 unique stems per candidate)
  const seen = new Set();
  for (const tok of tokens) {
    if (tok.isGibberish || tok.isContraction || isStopword(tok.norm)) continue;
    if (!tok.hasTelugu && tok.norm.length < 3) continue;
    const stem = stemSimpleKey(tok.norm);
    if (!stem || seen.has(stem)) continue;
    seen.add(stem);
    features[`tk:${hashFeatureToken(stem)}`] = 0.6;
    if (seen.size >= 10) break;
  }

  return features;
}

/**
 * Compute additive priority adjustment for a candidate from the local personal model.
 * Strictly returns 0 on an untrained model so cold-start behavior matches the deterministic baseline.
 */
export function scoreCandidateWithModel(model, candidate, kind = 'title') {
  if (!model || (model.trainedEntries <= 0 && model.titleAccepted <= 0 && model.subtitleAccepted <= 0)) {
    return 0;
  }

  const isTitle = kind === 'title';
  const weights = isTitle ? model.linearTitle : model.linearSubtitle;
  const bias = isTitle ? model.biasTitle : model.biasSubtitle;
  const winsMap = isTitle ? model.titleStyleWins : model.subtitleStyleWins;
  const seenMap = isTitle ? model.titleStyleSeen : model.subtitleStyleSeen;
  const lenSum = isTitle ? model.titleLengthSum : model.subtitleLengthSum;
  const lenCount = isTitle ? model.titleLengthCount : model.subtitleLengthCount;

  const feats = extractCandidateFeatures(candidate?.text, candidate?.style, kind);
  let margin = bias;
  for (const [k, val] of Object.entries(feats)) {
    if (Object.prototype.hasOwnProperty.call(weights, k)) {
      margin += weights[k] * val;
    }
  }
  const linearBoost = Math.tanh(margin * 0.65) * 16;

  // Empirical Bayes smoothed style win rate
  const styleKey = candidate?.style || 'unknown';
  const seen = Number(seenMap?.[styleKey] || 0);
  const wins = Number(winsMap?.[styleKey] || 0);
  const styleBoost = seen >= 2 ? ((wins + 1) / (seen + 2) - 0.5) * 12 : 0;

  // Gentle target-length preference once >= 3 real examples exist
  let lenBoost = 0;
  if (lenCount >= 3) {
    const meanLen = lenSum / lenCount;
    const wc = wordCountOf(candidate?.text);
    const diff = Math.abs(wc - meanLen);
    lenBoost = clamp((isTitle ? 1.8 - diff * 0.9 : 3.5 - diff * 0.6), -4, 4);
  }

  return linearBoost + styleBoost + lenBoost;
}

function applySgdStep(weights, bias, features, label, lr, l2 = 0.004) {
  let z = bias;
  for (const [k, val] of Object.entries(features)) {
    z += (weights[k] || 0) * val;
  }
  const pred = sigmoid(z);
  const err = label - pred;

  const nextBias = clamp(bias + lr * 0.25 * err, -3, 3);
  for (const [k, val] of Object.entries(features)) {
    const cur = weights[k] || 0;
    // Slight attenuation on anonymous token hashes so shape/style generalize faster
    const featLr = k.startsWith('tk:') ? lr * 0.65 : lr;
    weights[k] = clamp(cur + featLr * (err * val - l2 * cur), -3.5, 3.5);
  }
  return nextBias;
}

/**
 * Update a model object in-place-safe fashion (returns a cloned updated model).
 */
export function trainModelOnSelection(
  modelInput,
  { kind = 'title', chosen = null, shown = [], countAsAccepted = false } = {}
) {
  const model = sanitizeModelShape(modelInput);
  const isTitle = kind === 'title';
  const weights = isTitle ? model.linearTitle : model.linearSubtitle;
  const winsMap = isTitle ? model.titleStyleWins : model.subtitleStyleWins;
  const seenMap = isTitle ? model.titleStyleSeen : model.subtitleStyleSeen;
  let bias = isTitle ? model.biasTitle : model.biasSubtitle;

  const shownList = Array.isArray(shown) ? shown : [];
  const chosenTextNorm = String(chosen?.text || '').trim().toLowerCase();

  for (const item of shownList) {
    if (!item?.text) continue;
    const styleKey = item.style || 'unknown';
    seenMap[styleKey] = (seenMap[styleKey] || 0) + 1;
    const isChosen = chosenTextNorm && item.text.trim().toLowerCase() === chosenTextNorm;
    if (!isChosen) {
      const negFeats = extractCandidateFeatures(item.text, item.style, kind);
      bias = applySgdStep(weights, bias, negFeats, 0, 0.06);
    }
  }

  if (chosen?.text) {
    const styleKey = chosen.style || 'unknown';
    const posFeats = extractCandidateFeatures(chosen.text, styleKey, kind);
    bias = applySgdStep(weights, bias, posFeats, 1, 0.18);
    winsMap[styleKey] = (winsMap[styleKey] || 0) + 1;

    const wc = wordCountOf(chosen.text);
    if (wc > 0) {
      if (isTitle) {
        model.titleLengthSum += wc;
        model.titleLengthCount += 1;
      } else {
        model.subtitleLengthSum += wc;
        model.subtitleLengthCount += 1;
      }
    }
    if (countAsAccepted) {
      if (isTitle) model.titleAccepted += 1;
      else model.subtitleAccepted += 1;
    }
  }

  if (isTitle) {
    model.linearTitle = pruneWeightMap(weights);
    model.biasTitle = bias;
  } else {
    model.linearSubtitle = pruneWeightMap(weights);
    model.biasSubtitle = bias;
  }
  model.updatedAt = new Date().toISOString();
  return model;
}

function getCoreStemSet(text) {
  return new Set(
    tokenizeText(text)
      .filter((t) => !t.isGibberish && !t.isContraction && !isStopword(t.norm))
      .map((t) => stemSimpleKey(t.norm))
  );
}

function jaccard(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let common = 0;
  for (const x of a) if (b.has(x)) common += 1;
  return common / (a.size + b.size - common);
}

function inferTitleStyleFromText(text) {
  const clean = String(text || '').trim();
  const wc = wordCountOf(clean);
  if (clean.endsWith('?')) return 'reflective';
  if (/[—–]/.test(clean) && TELUGU_RE.test(clean)) return TELUGU_RE.test(clean.replace(/[^\p{L}]/gu, '')) ? 'paired' : 'bilingual';
  if (/\band\b/i.test(clean) && wc >= 3) return 'paired';
  if (tokenizeText(clean).some((t, i) => i > 0 && isSpanConnector(t.norm) && t.norm !== 'and')) return 'descriptive';
  if (wc <= 3) return 'minimal';
  return 'concise';
}

function inferSubtitleStyleFromText(text) {
  const clean = String(text || '').trim();
  if (clean.includes('·') || (/[—–]/.test(clean) && wordCountOf(clean) <= 6)) return 'themes';
  if (wordCountOf(clean) >= 7) return 'excerpt';
  return 'reflection';
}

/**
 * Pure trainer: updates a model from one real saved diary entry using the deterministic
 * baseline candidate generator function (injected to avoid circular imports).
 */
export function trainModelOnEntry(modelInput, entry, generateBaseline) {
  let model = sanitizeModelShape(modelInput);
  if (!entry || entry.passphrase_hash || entry.is_time_locked || entry.is_draft) {
    return model;
  }
  const title = String(entry.title || '').trim();
  const subtitle = String(entry.subtitle || '').trim();
  const body = String(entry.body || '').trim();
  if (!title || !body) return model;

  const postHash = entry.id ? hashFeatureToken(String(entry.id)) : '';
  if (postHash && model.trainedPostHashes.includes(postHash)) {
    return model;
  }

  const baseline = typeof generateBaseline === 'function' ? generateBaseline(body) : { titles: [], subtitles: [] };
  const titleCore = getCoreStemSet(title);

  // Match saved title against baseline candidates to learn preferred styles & contrast against ignored ones
  const titleShown = baseline.titles || [];
  let matchedTitle = null;
  let bestTitleSim = 0;
  for (const cand of titleShown) {
    const sim = jaccard(titleCore, getCoreStemSet(cand.text));
    if (sim > bestTitleSim) {
      bestTitleSim = sim;
      matchedTitle = cand;
    }
  }
  model = trainModelOnSelection(model, {
    kind: 'title',
    chosen: bestTitleSim >= 0.5 && matchedTitle ? matchedTitle : { text: title, style: inferTitleStyleFromText(title) },
    shown: titleShown,
    countAsAccepted: false,
  });

  if (subtitle) {
    const subCore = getCoreStemSet(subtitle);
    const subShown = baseline.subtitles || [];
    let matchedSub = null;
    let bestSubSim = 0;
    for (const cand of subShown) {
      const sim = jaccard(subCore, getCoreStemSet(cand.text));
      if (sim > bestSubSim) {
        bestSubSim = sim;
        matchedSub = cand;
      }
    }
    model = trainModelOnSelection(model, {
      kind: 'subtitle',
      chosen: bestSubSim >= 0.45 && matchedSub ? matchedSub : { text: subtitle, style: inferSubtitleStyleFromText(subtitle) },
      shown: subShown,
      countAsAccepted: false,
    });
  }

  model.trainedEntries += 1;
  if (postHash) {
    model.trainedPostHashes = [...model.trainedPostHashes, postHash].slice(-MAX_TRAINED_IDS);
  }
  model.updatedAt = new Date().toISOString();
  return model;
}

// ── localStorage persistence helpers (fail silently in private mode / SSR / Node) ──

function safeLocalStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadPersonalModel(userId) {
  const storage = safeLocalStorage();
  if (!storage) return createEmptyModel();
  try {
    const raw = storage.getItem(getStorageKey(userId));
    if (!raw) return createEmptyModel();
    return sanitizeModelShape(JSON.parse(raw));
  } catch {
    return createEmptyModel();
  }
}

export function savePersonalModel(userId, model) {
  const storage = safeLocalStorage();
  if (!storage) return false;
  try {
    storage.setItem(getStorageKey(userId), JSON.stringify(sanitizeModelShape(model)));
    return true;
  } catch {
    return false;
  }
}

export function resetPersonalModel(userId) {
  const storage = safeLocalStorage();
  if (!storage) return createEmptyModel();
  try {
    storage.removeItem(getStorageKey(userId));
  } catch {
    // ignore storage errors
  }
  return createEmptyModel();
}

export function getPersonalModelSummary(userId) {
  const model = loadPersonalModel(userId);
  const topTitleStyle = Object.entries(model.titleStyleWins).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const avgTitleWords = model.titleLengthCount >= 3 ? Number((model.titleLengthSum / model.titleLengthCount).toFixed(1)) : null;
  return {
    trainedEntries: model.trainedEntries,
    titleAccepted: model.titleAccepted,
    subtitleAccepted: model.subtitleAccepted,
    topTitleStyle,
    avgTitleWords,
    updatedAt: model.updatedAt,
    isActive: model.trainedEntries > 0 || model.titleAccepted > 0 || model.subtitleAccepted > 0,
  };
}

export function recordSuggestionChoice(userId, { kind = 'title', chosen = null, shown = [] } = {}) {
  if (!userId || !chosen?.text) return loadPersonalModel(userId);
  const current = loadPersonalModel(userId);
  const updated = trainModelOnSelection(current, {
    kind,
    chosen,
    shown,
    countAsAccepted: true,
  });
  savePersonalModel(userId, updated);
  return updated;
}
