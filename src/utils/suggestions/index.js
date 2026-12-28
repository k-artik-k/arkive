// Local, deterministic Title & Subtitle suggestion engine for arKive.
// Zero AI, zero models, zero network calls, zero external dependencies.

import { extractKeywordsAndPhrases } from './keyword-extractor.js';
import { generateSubtitleSuggestions } from './subtitle-generator.js';
import { extractReadableText } from './text-extractor.js';
import { generateTitleSuggestions } from './title-generator.js';

/**
 * Generate grounded title and subtitle suggestions from raw HTML or Markdown diary text.
 */
export function suggestEntryMeta({
  body = '',
  title = '',
  subtitle = '',
  offset = 0,
  maxTitles = 5,
  maxSubtitles = 3,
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
      },
    };
  }

  const analysis = extractKeywordsAndPhrases(extracted);
  const wordCount = extracted.sentences.reduce((sum, s) => sum + s.tokens.length, 0);

  const { titles, totalPool: titlePool } = generateTitleSuggestions(extracted, analysis, {
    max: maxTitles,
    offset: safeOffset,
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
    },
  };
}

export { extractReadableText, extractKeywordsAndPhrases };
