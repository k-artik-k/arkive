// Local, deterministic Title & Subtitle suggestion engine for arKive
// with an optional on-device personal statistical re-ranker (Option 1).
// Zero AI, zero pretrained models, zero network calls, zero external dependencies.

import { extractKeywordsAndPhrases } from './keyword-extractor.js';
import {
  createEmptyModel,
  getPersonalModelSummary,
  loadPersonalModel,
  recordSuggestionChoice,
  resetPersonalModel,
  savePersonalModel,
  trainModelOnEntry,
} from './personal-model.js';
import { generateSubtitleSuggestions } from './subtitle-generator.js';
import { extractReadableText } from './text-extractor.js';
import { generateTitleSuggestions } from './title-generator.js';

function generateBaselineForTraining(body) {
  const extracted = extractReadableText(body);
  if (extracted.sentences.length === 0) return { titles: [], subtitles: [] };
  const analysis = extractKeywordsAndPhrases(extracted);
  const { titles } = generateTitleSuggestions(extracted, analysis, { max: 10, offset: 0, personalModel: null });
  const { subtitles } = generateSubtitleSuggestions(extracted, analysis, titles, { max: 6, offset: 0, personalModel: null });
  return { titles, subtitles };
}

/**
 * Generate grounded title and subtitle suggestions from raw HTML or Markdown diary text.
 * If `personalModel` is provided (or `userId` resolves one from localStorage), candidates
 * are re-ranked using anonymous on-device statistical weights.
 */
export function suggestEntryMeta({
  body = '',
  title = '',
  subtitle = '',
  offset = 0,
  maxTitles = 5,
  maxSubtitles = 3,
  personalModel = undefined,
  userId = '',
} = {}) {
  const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));
  const extracted = extractReadableText(body);

  if (extracted.sentences.length === 0) {
    return {
      titles: [],
      subtitles: [],
      meta: {
        primaryMode: 'empty',
        wordCount: 0,
        truncated: extracted.truncated,
        canRegenerate: false,
        personalized: false,
        trainedEntries: 0,
      },
    };
  }

  const activeModel =
    personalModel === null
      ? null
      : personalModel !== undefined
        ? personalModel
        : userId
          ? loadPersonalModel(userId)
          : null;

  const isPersonalized = Boolean(
    activeModel &&
      (activeModel.trainedEntries > 0 || activeModel.titleAccepted > 0 || activeModel.subtitleAccepted > 0)
  );

  const analysis = extractKeywordsAndPhrases(extracted);
  const wordCount = extracted.sentences.reduce((sum, s) => sum + s.tokens.length, 0);

  const { titles, totalPool: titlePool } = generateTitleSuggestions(extracted, analysis, {
    max: maxTitles,
    offset: safeOffset,
    personalModel: isPersonalized ? activeModel : null,
  });

  const { subtitles, totalPool: subtitlePool } = generateSubtitleSuggestions(
    extracted,
    analysis,
    titles,
    {
      existingTitle: String(title || ''),
      existingSubtitle: String(subtitle || ''),
      max: maxSubtitles,
      offset: safeOffset,
      personalModel: isPersonalized ? activeModel : null,
    }
  );

  return {
    titles,
    subtitles,
    meta: {
      primaryMode: extracted.scriptProfile.primaryMode,
      wordCount,
      truncated: extracted.truncated,
      canRegenerate: titlePool > titles.length || subtitlePool > subtitles.length,
      personalized: isPersonalized,
      trainedEntries: activeModel?.trainedEntries || 0,
    },
  };
}

/**
 * Incrementally train the user's on-device personal ranker after saving an entry.
 */
export function trainFromEntry(userId, entry) {
  if (!userId || !entry) return createEmptyModel();
  const current = loadPersonalModel(userId);
  const updated = trainModelOnEntry(current, entry, generateBaselineForTraining);
  if (updated.trainedEntries !== current.trainedEntries || updated.updatedAt !== current.updatedAt) {
    savePersonalModel(userId, updated);
  }
  return updated;
}

/**
 * Train the on-device personal ranker over a batch of existing entries (processed purely in memory).
 */
export function trainFromEntriesBatch(userId, entries = [], { reset = false } = {}) {
  if (!userId) return { trainedCount: 0, skippedCount: 0, model: createEmptyModel() };
  let model = reset ? createEmptyModel() : loadPersonalModel(userId);
  const before = model.trainedEntries;
  let skippedCount = 0;

  for (const entry of Array.isArray(entries) ? entries : []) {
    const prevCount = model.trainedEntries;
    model = trainModelOnEntry(model, entry, generateBaselineForTraining);
    if (model.trainedEntries === prevCount) skippedCount += 1;
  }

  savePersonalModel(userId, model);
  return {
    trainedCount: model.trainedEntries - before,
    skippedCount,
    model,
  };
}

export {
  extractReadableText,
  extractKeywordsAndPhrases,
  loadPersonalModel,
  resetPersonalModel,
  recordSuggestionChoice,
  getPersonalModelSummary,
};
