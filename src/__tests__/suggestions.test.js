import { describe, it, expect } from 'vitest';
import {
  extractKeywordsAndPhrases,
  extractReadableText,
  suggestEntryMeta,
} from '../utils/suggestions';
import { buildImportPayloadFromMarkdown } from '../utils/exportImport';

describe('local deterministic Title & Subtitle suggestion engine', () => {
  it('returns nothing for empty, whitespace, punctuation-only, or emoji-only input', () => {
    for (const sample of ['', '   \n\t  ', ',,, ... !!! ???', '☕🌧️🌙✨', '<p><br></p>']) {
      const res = suggestEntryMeta({ body: sample });
      expect(res.titles).toEqual([]);
      expect(res.subtitles).toEqual([]);
      expect(res.meta.wordCount).toBe(0);
    }
  });

  it('handles gibberish-only smash text without fabricating titles', () => {
    const res = suggestEntryMeta({
      body: 'sdiughoearhgozhg oiarhghorhu aoeurghoaejgoi oiasrhgoenrgn',
    });
    expect(res.titles).toEqual([]);
    expect(res.subtitles).toEqual([]);
  });

  it('generates minimal faithful suggestions for very short entries without inventing context', () => {
    const res = suggestEntryMeta({ body: 'Coffee rain.' });
    expect(res.titles.length).toBeGreaterThanOrEqual(1);
    expect(res.titles.length).toBeLessThanOrEqual(2);
    expect(res.subtitles).toEqual([]);
    expect(res.titles[0].text.toLowerCase()).toMatch(/coffee|rain/);
  });

  it('extracts clean text from Markdown, TipTap HTML, URLs, wikilinks, and emojis', () => {
    const raw = [
      '<h1>Weekend Bake</h1>',
      '<p>Tried <strong>sourdough bread</strong> with [[Sunday Notes]] ☕ https://example.com/recipe</p>',
      '<img src="/api/images/serve/u1/pic.jpg" alt="loaf" />',
      '<audio controls src="/api/images/serve/u1/memo.webm"></audio>',
      '- [x] Preheat Dutch oven',
      '> Best crust so far!',
    ].join('\n');

    const extracted = extractReadableText(raw);
    const joined = extracted.lines.join(' ');
    expect(joined).toContain('sourdough bread');
    expect(joined).toContain('Sunday Notes');
    expect(joined).not.toContain('https://example.com');
    expect(joined).not.toContain('/api/images/serve/');
    expect(joined).not.toContain('☕');

    const res = suggestEntryMeta({ body: raw });
    expect(res.titles.length).toBeGreaterThanOrEqual(2);
    expect(res.subtitles.length).toBeGreaterThanOrEqual(1);
  });

  it('filters stopwords, generic titles, and date headers while keeping real phrases', () => {
    const body = [
      '17th December 2026',
      'My day was just really good and I did some random thoughts and things.',
      'Spent two hours debugging the router firmware and soldering a broken charger cable.',
      'Later watched the evening sky turn orange from the rooftop balcony.',
    ].join('\n');

    const extracted = extractReadableText(body);
    expect(extracted.lines.some((l) => /17th December 2026/i.test(l))).toBe(false);

    const analysis = extractKeywordsAndPhrases(extracted);
    const kwKeys = analysis.keywords.map((k) => k.key);
    expect(kwKeys).not.toContain('the');
    expect(kwKeys).not.toContain('really');
    expect(kwKeys).not.toContain('things');
    expect(kwKeys).toContain('router');
    expect(kwKeys).toContain('firmware');

    const res = suggestEntryMeta({ body });
    for (const t of res.titles) {
      expect(['my day', 'random thoughts', 'another day', 'life update', 'daily journal']).not.toContain(
        t.text.toLowerCase()
      );
    }
    expect(res.titles.length).toBeGreaterThanOrEqual(3);
    expect(res.subtitles.length).toBeGreaterThanOrEqual(2);
  });

  it('handles pure Telugu script entries and preserves combining vowel marks intact', () => {
    const body = [
      'ఈరోజు ఉదయం నేను ఆలయానికి వెళ్ళాను.',
      'అక్కడ ప్రశాంతమైన వాతావరణం చాలా బాగా అనిపించింది.',
      'సాయంత్రం పుస్తకాల దుకాణానికి వెళ్ళి కొత్త నవల కొన్నాను.',
      'ఇంటికి వచ్చాక వేడి కాఫీ తాగుతూ చదివాను.',
    ].join('\n');

    const res = suggestEntryMeta({ body });
    expect(res.meta.primaryMode).toBe('telugu');
    expect(res.titles.length).toBeGreaterThanOrEqual(2);
    expect(res.subtitles.length).toBeGreaterThanOrEqual(1);
    const allOutput = [...res.titles, ...res.subtitles].map((x) => x.text).join(' ');
    expect(allOutput).toMatch(/[\u0C00-\u0C7F]/);
    // Telugu stopwords should not become standalone title
    expect(res.titles.some((t) => t.text === 'నేను' || t.text === 'చాలా')).toBe(false);
  });

  it('handles mixed English, Telugu script, and Tenglish with stretched words and smash noise', () => {
    const body = [
      'Morning campus vella cb 350 lo.',
      'Coke station lo lunch chesam and libraries lo చదువుకున్నాను chalaaaaaaaaa.',
      'sdiughoearhgozhg oiarhghorhu',
      'Evening Tenneti park ki veldam ani plan chesam. Moon చాలా అందంగా ఉంది.',
      'Came home and debugged arkive css bugs.',
    ].join('\n');

    const res = suggestEntryMeta({ body });
    expect(res.meta.primaryMode).toBe('mixed');
    const combined = [...res.titles, ...res.subtitles].map((x) => x.text).join(' ').toLowerCase();
    expect(combined).not.toContain('sdiughoearhgozhg');
    expect(combined).not.toContain('oiarhghorhu');
    expect(combined).not.toContain('chalaaaaaaaaa');
    expect(res.titles.length).toBeGreaterThanOrEqual(3);
    expect(res.subtitles.length).toBeGreaterThanOrEqual(1);
  });

  it('handles dialogue, questions, duplicate prevention, and deterministic regeneration', () => {
    const body = [
      'Why does rain always feel calmer at midnight?',
      '"Leave the balcony door open," she said while making ginger tea.',
      'The kettle whistled, notebooks stayed open on the wooden desk, and street traffic faded.',
      'Wrote down notes for the autumn photography walk and checked bus timings.',
    ].join('\n');

    const run1 = suggestEntryMeta({ body, offset: 0 });
    const run2 = suggestEntryMeta({ body, offset: 0 });
    expect(run1).toEqual(run2);

    const uniqueTitles = new Set(run1.titles.map((t) => t.text.toLowerCase()));
    expect(uniqueTitles.size).toBe(run1.titles.length);

    // Passing an existing title ensures subtitles complement rather than repeat it
    const withTitle = suggestEntryMeta({ body, title: 'Ginger Tea and Balcony Rain' });
    for (const s of withTitle.subtitles) {
      expect(s.text.toLowerCase()).not.toBe('ginger tea and balcony rain');
    }

    if (run1.meta.canRegenerate) {
      const rotated = suggestEntryMeta({ body, offset: 1 });
      expect(rotated.titles).not.toEqual(run1.titles);
    }
  });

  it('bounds extremely long entries cleanly and reports truncation', () => {
    const paragraph =
      'Spent the afternoon organizing archive folders, sketching interface layouts, and testing offline backups on the laptop.';
    const huge = Array.from({ length: 160 }, () => paragraph).join('\n\n');
    expect(huge.length).toBeGreaterThan(12000);

    const start = performance.now();
    const res = suggestEntryMeta({ body: huge });
    const elapsedMs = performance.now() - start;

    expect(res.meta.truncated).toBe(true);
    expect(res.titles.length).toBeGreaterThanOrEqual(1);
    expect(elapsedMs).toBeLessThan(1000);
  });

  it('builds arKive v2 Markdown import payloads with target space override and generated titles', () => {
    const md = [
      '17th December 2026',
      'Spent morning fixing the bicycle chain and testing brake pads near the park.',
      'Later bought warm filter coffee and finished two chapters before dinner.',
      '',
      '18th December 2026 | Harbor Walk | Cool breeze and lighthouse photos',
      'Walked along the pier after sunset and took wide shots of the boats.',
    ].join('\n');

    const payload = buildImportPayloadFromMarkdown(md, { targetSpaceName: 'Dinacharya' });
    expect(payload.version).toBe(2);
    expect(payload.spaces).toHaveLength(1);
    expect(payload.spaces[0].name).toBe('Dinacharya');
    expect(payload.posts).toHaveLength(2);
    expect(payload.posts[0].date_tag).toBe('2026-12-17');
    expect(payload.posts[0].title).not.toBe('17th December 2026');
    expect(payload.posts[0].subtitle.length).toBeGreaterThan(0);
    expect(payload.posts[1].title).toBe('Harbor Walk');
    expect(payload.posts[1].subtitle).toBe('Cool breeze and lighthouse photos');
    expect(payload.posts.every((p) => p.space_id === payload.spaces[0].id)).toBe(true);
  });

  it('blocks contractions, Tenglish verb leaks, standalone adjectives, and dangling subtitle fragments', () => {
    const englishRant =
      `Can't believe how exhausted I am after that three-hour group meeting. Nobody read the notes, everyone talked in circles, and I still ended up rewriting half the slides before midnight. Honestly don't know why I keep saying yes.`;
    const rantRes = suggestEntryMeta({ body: englishRant });
    const rantTitles = rantRes.titles.map((t) => t.text.toLowerCase());
    expect(rantTitles.every((t) => !/\b(?:can't|don't|didn't)\b/.test(t))).toBe(true);
    expect(rantTitles.some((t) => t === 'group meeting')).toBe(true);
    expect(rantRes.subtitles.every((s) => !/^(?:and|but|or|so|yet)\s/i.test(s.text))).toBe(true);
    expect(rantRes.subtitles.every((s) => !s.text.endsWith('...'))).toBe(true);

    const stretched =
      `That movie was sooooo goood and the ending felt totally freeee and coool. Met my friends at the food court afterwards and laughed till my stomach hurt.`;
    const stretchedRes = suggestEntryMeta({ body: stretched });
    const stretchedSub = stretchedRes.subtitles.map((s) => s.text.toLowerCase()).join(' ');
    expect(stretchedSub).toContain('so good');
    expect(stretchedSub).toContain('free and cool');
    expect(stretchedRes.titles.some((t) => t.text.toLowerCase() === 'court')).toBe(false);

    const rareValid = `Worked on my presentation strengths and saw a gorgeous spontaneous sunset near the lake.`;
    const rareRes = suggestEntryMeta({ body: rareValid });
    expect(rareRes.titles.some((t) => t.text === 'Sunset Near the Lake')).toBe(true);
    expect(rareRes.titles.some((t) => t.text === 'Presentation Strengths')).toBe(true);
    expect(rareRes.titles.some((t) => t.text === 'Gorgeous')).toBe(false);

    const tenglish =
      `Eeroju em cheyyalo ardham kaale, phone scroll chesthu morning motham waste chesesa. Madhyahnam nanna tho matladi konchem clarity vachindi. Evening guitar practice chesanu and new chord progression try chesa.`;
    const tengRes = suggestEntryMeta({ body: tenglish });
    const tengTitles = tengRes.titles.map((t) => t.text.toLowerCase());
    for (const leaked of ['chesanu', 'chesesa', 'ardham', 'kaale', 'taruvatha', 'guitar']) {
      expect(tengTitles).not.toContain(leaked);
    }
    expect(tengTitles).toContain('guitar practice');
  });
});
