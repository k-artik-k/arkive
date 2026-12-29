import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EntrySuggestions from '../components/EntrySuggestions';
import { getPersonalModelSummary, resetPersonalModel } from '../utils/suggestions';

const SAMPLE_BODY =
  'Visited the science museum after lunch and saw the astronomy dome show. Later bought filter coffee near the railway station and finished reading two chapters on SQLite indexing.';

describe('EntrySuggestions component', () => {
  beforeEach(() => {
    resetPersonalModel('ui-user-1');
  });

  it('stays collapsed until requested, lets user pick title/subtitle, regenerate, and dismiss', async () => {
    const user = userEvent.setup();
    const onSelectTitle = vi.fn();
    const onSelectSubtitle = vi.fn();

    render(
      <EntrySuggestions
        body={SAMPLE_BODY}
        title=""
        subtitle=""
        userId="ui-user-1"
        onSelectTitle={onSelectTitle}
        onSelectSubtitle={onSelectSubtitle}
      />
    );

    expect(screen.queryByRole('region', { name: 'Title and subtitle suggestions' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Suggest title & subtitle/i }));
    expect(screen.getByRole('region', { name: 'Title and subtitle suggestions' })).toBeInTheDocument();

    const titleGroup = screen.getByText('Title ideas').closest('.entry-suggestions-group');
    const firstTitleBtn = titleGroup.querySelector('button.entry-suggestion-chip');
    expect(firstTitleBtn).not.toBeDisabled();
    await user.click(firstTitleBtn);
    expect(onSelectTitle).toHaveBeenCalledWith(firstTitleBtn.textContent);

    const subGroup = screen.getByText('Subtitle ideas').closest('.entry-suggestions-group');
    const firstSubBtn = subGroup.querySelector('button.entry-suggestion-chip');
    expect(firstSubBtn).not.toBeDisabled();
    await user.click(firstSubBtn);
    expect(onSelectSubtitle).toHaveBeenCalledWith(firstSubBtn.textContent);

    const summary = getPersonalModelSummary('ui-user-1');
    expect(summary.titleAccepted).toBe(1);
    expect(summary.subtitleAccepted).toBe(1);
    expect(summary.isActive).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('region', { name: 'Title and subtitle suggestions' })).not.toBeInTheDocument();
  });

  it('never overwrites an existing title or subtitle', async () => {
    const user = userEvent.setup();
    const onSelectTitle = vi.fn();
    const onSelectSubtitle = vi.fn();

    render(
      <EntrySuggestions
        body={SAMPLE_BODY}
        title="Existing Title"
        subtitle="Existing Subtitle"
        onSelectTitle={onSelectTitle}
        onSelectSubtitle={onSelectSubtitle}
      />
    );

    await user.click(screen.getByRole('button', { name: /Suggest title & subtitle/i }));

    expect(screen.getByText('Clear title to apply')).toBeInTheDocument();
    expect(screen.getByText('Clear subtitle to apply')).toBeInTheDocument();

    const chips = screen.getAllByRole('button').filter((btn) => btn.classList.contains('entry-suggestion-chip'));
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) {
      expect(chip).toBeDisabled();
      await user.click(chip);
    }
    expect(onSelectTitle).not.toHaveBeenCalled();
    expect(onSelectSubtitle).not.toHaveBeenCalled();
  });
});
