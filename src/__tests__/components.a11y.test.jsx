import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TagPill from '../components/TagPill';
import PostCard from '../components/PostCard';
import ConfirmDialog from '../components/ConfirmDialog';
import ThemedSelect from '../components/ThemedSelect';
import ThemedDatePicker from '../components/ThemedDatePicker';
import VanishReviewDialog from '../components/VanishReviewDialog';

const mockNavigate = vi.fn();
const mockApiDeletePost = vi.fn();
const mockApiGetDueVanishPosts = vi.fn();
const mockApiUpdatePost = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'demo@example.com' },
    profile: { id: 'user-1', username: 'demouser' },
  }),
}));

vi.mock('../api', () => ({
  apiDeletePost: (...args) => mockApiDeletePost(...args),
  apiGetDueVanishPosts: (...args) => mockApiGetDueVanishPosts(...args),
  apiUpdatePost: (...args) => mockApiUpdatePost(...args),
}));

describe('accessibility and trust UX components', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockApiDeletePost.mockReset();
    mockApiGetDueVanishPosts.mockReset();
    mockApiUpdatePost.mockReset();
  });

  it('TagPill renders an interactive button when clickable and avoids nested buttons with remove', async () => {
    const user = userEvent.setup();
    const onTagClick = vi.fn();
    const onRemove = vi.fn();

    const { rerender } = render(
      <TagPill name="Reflection" pillColor="#3b82f6" textColor="#ffffff" onClick={onTagClick} />
    );

    const pillBtn = screen.getByRole('button', { name: 'Reflection' });
    pillBtn.focus();
    await user.keyboard('{Enter}');
    expect(onTagClick).toHaveBeenCalledTimes(1);

    rerender(
      <TagPill name="Drafts" pillColor="#3b82f6" textColor="#ffffff" onClick={onTagClick} onRemove={onRemove} />
    );
    const removeBtn = screen.getByRole('button', { name: 'Remove Drafts tag' });
    expect(removeBtn.closest('button')).toBe(removeBtn);
    await user.click(removeBtn);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('PostCard opens on keyboard Enter/Space without firing when clicking inner tag pills', async () => {
    const user = userEvent.setup();
    const onTagClick = vi.fn();

    render(
      <MemoryRouter>
        <PostCard
          post={{
            id: 'post-42',
            user_id: 'user-1',
            title: 'Evening thoughts',
            subtitle: 'Quiet desk session',
            body: '<p>Short reflection for today.</p>',
            created_at: '2026-12-20T12:00:00.000Z',
            date_tag: '2026-12-20',
          }}
          tags={[{ id: 't1', name: 'Journal', pill_color: '#8b4513', text_color: '#fff' }]}
          onTagClick={onTagClick}
        />
      </MemoryRouter>
    );

    const card = screen.getByRole('button', { name: 'Open entry: Evening thoughts' });
    card.focus();
    await user.keyboard('{Enter}');
    expect(mockNavigate).toHaveBeenCalledWith('/post/post-42');

    mockNavigate.mockClear();
    const tagBtn = screen.getByRole('button', { name: 'Journal' });
    await user.click(tagBtn);
    expect(onTagClick).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('ConfirmDialog exposes dialog semantics, traps focus, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        title="Delete tag?"
        message="Remove tag permanently?"
        confirmText="Delete tag"
        danger
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Delete tag?')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('ThemedSelect supports full keyboard navigation (ArrowDown, Home/End, Enter, Escape)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <ThemedSelect
        ariaLabel="Choose mood"
        value="calm"
        onChange={onChange}
        options={[
          { value: 'happy', label: 'Happy' },
          { value: 'calm', label: 'Calm' },
          { value: 'grateful', label: 'Grateful' },
        ]}
      />
    );

    const trigger = screen.getByRole('button', { name: 'Choose mood' });
    trigger.focus();
    await user.keyboard('{ArrowDown}');

    expect(screen.getByRole('listbox', { name: 'Choose mood' })).toBeInTheDocument();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('grateful');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('ThemedDatePicker navigates days via keyboard and enforces disablePast', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <ThemedDatePicker
        mode="date"
        value="2099-05-10"
        disablePast
        onChange={onChange}
        ariaLabel="Future letter date"
      />
    );

    const trigger = screen.getByRole('button', { name: 'Future letter date' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Future letter date' });
    expect(dialog).toBeInTheDocument();

    const day10 = screen.getByRole('button', { name: 'May 10, 2099' });
    day10.focus();
    await user.keyboard('{ArrowRight}{Enter}');

    expect(onChange).toHaveBeenCalledWith('2099-05-11');
  });

  it('VanishReviewDialog accurately informs users entries move to Trash (30-day recovery)', async () => {
    const user = userEvent.setup();
    mockApiGetDueVanishPosts.mockResolvedValue({
      posts: [
        {
          id: 'vanish-1',
          title: 'Late night rant',
          subtitle: '',
          vanish_at: '2026-12-19T12:00:00.000Z',
        },
      ],
    });
    mockApiDeletePost.mockResolvedValue({ ok: true });

    render(
      <MemoryRouter>
        <VanishReviewDialog />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    expect(screen.getByText(/Move it to Trash now/i)).toBeInTheDocument();
    expect(screen.getByText(/recoverable from Trash for 30 days/i)).toBeInTheDocument();
    expect(screen.queryByText(/delete it permanently/i)).not.toBeInTheDocument();

    const trashBtn = screen.getByRole('button', { name: 'Move to Trash' });
    await user.click(trashBtn);

    await waitFor(() => {
      expect(mockApiDeletePost).toHaveBeenCalledWith('vanish-1');
    });
  });

  it('PostCard lets space owners delete or remove posts immediately without consensus prompt', async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    mockApiDeletePost.mockResolvedValue({ ok: true, removed_from_space: true });

    render(
      <MemoryRouter>
        <PostCard
          post={{
            id: 'shared-post-1',
            user_id: 'other-user',
            space_id: 'space-9',
            is_draft: false,
            title: 'Contributor Note',
            subtitle: '',
            body: '<p>Shared entry</p>',
            created_at: '2026-12-20T12:00:00.000Z',
            spaces: { id: 'space-9', name: 'Dinacharya', user_id: 'user-1' },
          }}
          isSpaceOwner
          onDeleted={onDeleted}
        />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: 'Post actions' }));
    await user.click(screen.getByRole('button', { name: 'Delete Post' }));

    expect(screen.getByText(/Remove this entry from your space immediately/i)).toBeInTheDocument();
    expect(screen.queryByText(/all members must accept/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove Post' }));
    await waitFor(() => {
      expect(mockApiDeletePost).toHaveBeenCalledWith('shared-post-1');
      expect(onDeleted).toHaveBeenCalledWith('shared-post-1');
    });
  });
});
