import { describe, it, expect, beforeEach } from 'vitest';
import {
  getPersonalModelSummary,
  loadPersonalModel,
  recordSuggestionChoice,
  resetPersonalModel,
  suggestEntryMeta,
  trainFromEntriesBatch,
  trainFromEntry,
} from '../utils/suggestions';
import {
  createEmptyModel,
  scoreCandidateWithModel,
  trainModelOnSelection,
} from '../utils/suggestions/personal-model';

const USER_ID = 'test-user-ranker';

describe('local personal suggestion re-ranker (Option 1)', () => {
  beforeEach(() => {
    resetPersonalModel(USER_ID);
  });

  it('has zero effect on cold start (untrained model)', () => {
    const body =
      'Woke up early for the harbor walk along the pier. Had filter coffee at a tiny stall near the boatyard and took photos of the gulls.';
    const baseline = suggestEntryMeta({ body, personalModel: null });
    const cold = suggestEntryMeta({ body, personalModel: createEmptyModel() });
    expect(cold.titles).toEqual(baseline.titles);
    expect(cold.subtitles).toEqual(baseline.subtitles);
    expect(cold.meta.personalized).toBe(false);
    expect(scoreCandidateWithModel(createEmptyModel(), { text: 'Filter Coffee', style: 'minimal' }, 'title')).toBe(0);
  });

  it('learns style and length preferences and boosts matching candidates', () => {
    let model = createEmptyModel();
    const shown = [
      { text: 'Filter Coffee', style: 'minimal' },
      { text: 'Walk Along the Pier', style: 'descriptive' },
      { text: 'Filter Coffee and Harbor Walk', style: 'paired' },
    ];

    for (let i = 0; i < 6; i++) {
      model = trainModelOnSelection(model, {
        kind: 'title',
        chosen: shown[1], // descriptive span preferred repeatedly
        shown,
        countAsAccepted: true,
      });
    }

    const descriptiveScore = scoreCandidateWithModel(
      model,
      { text: 'Sunset Near the Lake', style: 'descriptive' },
      'title'
    );
    const minimalScore = scoreCandidateWithModel(
      model,
      { text: 'Lake Sunset', style: 'minimal' },
      'title'
    );
    expect(descriptiveScore).toBeGreaterThan(minimalScore);
  });

  it('stores only anonymous hashed feature weights (zero plaintext diary content)', () => {
    const secretWord = 'HyperUniqueBicycleChain';
    trainFromEntry(USER_ID, {
      id: 'post-secret-1',
      title: `${secretWord} Repair`,
      subtitle: `Fixed the ${secretWord} outside near the porch`,
      body: `Spent an hour greasing the ${secretWord} and checking brake pads before sunset.`,
      passphrase_hash: null,
      is_draft: false,
    });

    const rawStored = window.localStorage.getItem(`arkive_suggestion_model:${USER_ID}`);
    expect(rawStored).toBeTruthy();
    expect(rawStored.toLowerCase()).not.toContain(secretWord.toLowerCase());
    expect(rawStored.toLowerCase()).not.toContain('greasing');
    expect(rawStored.toLowerCase()).not.toContain('brake pads');

    const summary = getPersonalModelSummary(USER_ID);
    expect(summary.trainedEntries).toBe(1);
    expect(summary.isActive).toBe(true);
  });

  it('ignores encrypted posts, drafts, and duplicate batch IDs', () => {
    const entries = [
      {
        id: 'p1',
        title: 'Harbor Walk',
        subtitle: 'Cool breeze by the pier',
        body: 'Walked along the harbor pier with filter coffee and watched the gulls.',
        passphrase_hash: null,
        is_draft: false,
      },
      {
        id: 'p2-locked',
        title: 'Secret Note',
        subtitle: '',
        body: '',
        passphrase_hash: 'hash-abc',
        is_draft: false,
      },
      {
        id: 'p3-draft',
        title: 'Rough Draft',
        subtitle: '',
        body: 'Draft notes on router firmware debugging.',
        passphrase_hash: null,
        is_draft: true,
      },
    ];

    const first = trainFromEntriesBatch(USER_ID, entries);
    expect(first.trainedCount).toBe(1);
    expect(first.skippedCount).toBe(2);

    // Re-running batch skips already-trained ID p1
    const second = trainFromEntriesBatch(USER_ID, entries);
    expect(second.trainedCount).toBe(0);
    expect(second.skippedCount).toBe(3);
  });

  it('persists chip clicks and cleanly resets on demand', () => {
    recordSuggestionChoice(USER_ID, {
      kind: 'title',
      chosen: { text: 'Debugging the Router Firmware', style: 'descriptive' },
      shown: [
        { text: 'DNS Lease', style: 'minimal' },
        { text: 'Debugging the Router Firmware', style: 'descriptive' },
      ],
    });
    const loaded = loadPersonalModel(USER_ID);
    expect(loaded.titleAccepted).toBe(1);

    const meta = suggestEntryMeta({
      body: 'Spent hours debugging the router firmware after a sudden Wi-Fi disconnect.',
      userId: USER_ID,
    });
    expect(meta.meta.personalized).toBe(true);

    resetPersonalModel(USER_ID);
    expect(getPersonalModelSummary(USER_ID).isActive).toBe(false);
  });
});
