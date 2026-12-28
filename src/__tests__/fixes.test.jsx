import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { buildYearOptions } from '../utils/dateHelpers';
import {
  computeAchievements,
  normalizePostRow,
  shouldRequireSharedDeleteConsensus,
  validateDiaryDateTag,
} from '../../api-lib/helpers';
import { REACTION_OPTIONS } from '../utils/preferences';
import { sortPostsByCreatedAt } from '../utils/postOrdering';
import ThemedDatePicker from '../components/ThemedDatePicker';
import Login from '../pages/Login';
import ForgotPassword from '../pages/ForgotPassword';
import Home from '../pages/Home';
import { invalidateFeedCache } from '../utils/scrollAndCache';

const mockSignIn = vi.fn();
const mockForgotReset = vi.fn();
const mockGetPosts = vi.fn();
const mockGetPinnedPosts = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'kartik@example.com' },
    profile: { id: 'user-1', username: 'kartik', preferences: {} },
    biometricEnabled: false,
    signIn: (...args) => mockSignIn(...args),
    signInWithGoogle: vi.fn(),
  }),
}));

vi.mock('../api', () => ({
  apiForgotPasswordReset: (...args) => mockForgotReset(...args),
  apiGetPosts: (...args) => mockGetPosts(...args),
  apiGetPinnedPosts: (...args) => mockGetPinnedPosts(...args),
  apiGetTags: vi.fn().mockResolvedValue({ tags: [] }),
  apiGetSpaces: vi.fn().mockResolvedValue({ owned: [], shared: [] }),
  apiGetOnThisDayPosts: vi.fn().mockResolvedValue({ posts: [] }),
  apiGetMomentum: vi.fn().mockResolvedValue({ currentStreak: 2, monthEntries: 3, last7: [] }),
  apiCreatePost: vi.fn(),
  apiBulkPosts: vi.fn(),
}));

describe('year ordering, future-date blocking, scheduled posts, and auth UX', () => {
  beforeEach(() => {
    invalidateFeedCache();
    window.IntersectionObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    };
    mockSignIn.mockReset().mockResolvedValue({ error: null });
    mockForgotReset.mockReset().mockResolvedValue({ ok: true });
    mockGetPosts.mockReset().mockResolvedValue({ posts: [], hasMore: false });
    mockGetPinnedPosts.mockReset().mockResolvedValue({ posts: [] });
  });

  it('builds ascending year options dynamically capped at current year', () => {
    const currentYear = new Date().getFullYear();
    const years = buildYearOptions(1970, currentYear);
    expect(years[0]).toBe(1970);
    expect(years[years.length - 1]).toBe(currentYear);
    expect(years.every((y, idx) => idx === 0 || y > years[idx - 1])).toBe(true);
  });

  it('rejects future diary entry dates while allowing today and past dates', () => {
    expect(validateDiaryDateTag('2024-05-12', '2026-12-23')).toEqual({ value: '2024-05-12' });
    expect(validateDiaryDateTag('2026-12-23', '2026-12-23')).toEqual({ value: '2026-12-23' });
    expect(validateDiaryDateTag('2099-01-01', '2026-12-23').error).toMatch(/future/i);
    expect(validateDiaryDateTag('2026-02-30', '2026-12-23').error).toMatch(/invalid/i);
  });

  it('marks non-draft future scheduled posts as is_scheduled in normalizePostRow', () => {
    const futureRow = normalizePostRow(
      {
        id: 'p1',
        user_id: 'u1',
        title: 'Tomorrow note',
        is_draft: 0,
        scheduled_at: '2099-01-01T10:00:00.000Z',
        created_at: '2026-12-23T08:00:00.000Z',
        updated_at: '2026-12-23T08:00:00.000Z',
      },
      new Map(),
      new Map(),
      new Map(),
      '2026-12-23T12:00:00.000Z'
    );
    expect(futureRow.is_scheduled).toBe(true);

    const draftRow = normalizePostRow(
      {
        id: 'p2',
        user_id: 'u1',
        title: 'Draft note',
        is_draft: 1,
        scheduled_at: '2099-01-01T10:00:00.000Z',
        created_at: '2026-12-23T08:00:00.000Z',
        updated_at: '2026-12-23T08:00:00.000Z',
      },
      new Map(),
      new Map(),
      new Map(),
      '2026-12-23T12:00:00.000Z'
    );
    expect(draftRow.is_scheduled).toBe(false);
  });

  it('disables future days and caps next month when disableFuture is set on ThemedDatePicker', () => {
    const handleChange = vi.fn();
    render(
      <ThemedDatePicker
        mode="date"
        value=""
        onChange={handleChange}
        disableFuture
        ariaLabel="Entry date"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Entry date' }));
    const nextMonthBtn = screen.getByRole('button', { name: 'Next month' });
    expect(nextMonthBtn).toBeDisabled();

    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    if (tomorrow.getMonth() === now.getMonth()) {
      const tomorrowBtn = screen.getByRole('button', {
        name: new RegExp(`${tomorrow.getDate()}, ${tomorrow.getFullYear()}`),
      });
      expect(tomorrowBtn).toBeDisabled();
    }
  });

  it('allows username sign-in and exposes Forgot password link on Login', async () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    expect(screen.getByPlaceholderText('Username or email')).toHaveAttribute('type', 'text');
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );

    fireEvent.change(screen.getByPlaceholderText('Username or email'), {
      target: { value: 'kartik_diary' },
    });
    fireEvent.change(screen.getByPlaceholderText('Password'), {
      target: { value: 'secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith('kartik_diary', 'secret123');
    });
  });

  it('submits username/email and recovery code on ForgotPassword', async () => {
    render(
      <MemoryRouter>
        <ForgotPassword />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText('Username or email'), {
      target: { value: 'kartik_diary' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Recovery code/i), {
      target: { value: 'ARK-1111-2222-3333-4444' },
    });
    fireEvent.change(screen.getByPlaceholderText('New password (min 6 chars)'), {
      target: { value: 'newpass123' },
    });
    fireEvent.change(screen.getByPlaceholderText('Confirm new password'), {
      target: { value: 'newpass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset Password' }));

    await waitFor(() => {
      expect(mockForgotReset).toHaveBeenCalledWith({
        identifier: 'kartik_diary',
        recovery_code: 'ARK-1111-2222-3333-4444',
        new_password: 'newpass123',
      });
    });
  });

  it('keeps Home strictly personal with Scheduled filter and removes All (incl. Shared) and Mood UI', async () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Scheduled' })).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /All \(incl\. Shared\)/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /All moods/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mood' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Scheduled' }));
    await waitFor(() => {
      expect(mockGetPosts).toHaveBeenCalledWith(
        expect.objectContaining({
          scheduled: true,
          drafts: false,
        })
      );
    });
  });

  it('uses scheduled_at as effective publish timestamp once live and orders by published_at', () => {
    const liveScheduled = normalizePostRow(
      {
        id: 'p-live-sched',
        user_id: 'u1',
        title: 'Scheduled morning note',
        is_draft: 0,
        scheduled_at: '2026-12-23T09:00:00.000Z',
        created_at: '2026-12-20T05:00:00.000Z',
        updated_at: '2026-12-20T05:00:00.000Z',
      },
      new Map(),
      new Map(),
      new Map(),
      '2026-12-23T10:00:00.000Z'
    );
    expect(liveScheduled.is_scheduled).toBe(false);
    expect(liveScheduled.published_at).toBe('2026-12-23T09:00:00.000Z');
    expect(liveScheduled.created_at).toBe('2026-12-23T09:00:00.000Z');

    const sorted = sortPostsByCreatedAt([
      { id: 'older', created_at: '2026-12-22T12:00:00.000Z' },
      liveScheduled,
    ]);
    expect(sorted[0].id).toBe('p-live-sched');
  });

  it('includes dislike reaction option and computes streak achievements cleanly', () => {
    expect(REACTION_OPTIONS.some((r) => r.key === 'dislike')).toBe(true);

    const achievements = computeAchievements({
      totalEntries: 12,
      longestStreak: 7,
      currentStreak: 3,
    });
    const unlockedIds = achievements.filter((a) => a.unlocked).map((a) => a.id);
    expect(unlockedIds).toEqual(expect.arrayContaining(['first_entry', 'streak_3', 'streak_7', 'entries_10']));
    expect(unlockedIds).not.toContain('streak_21');
  });

  it('ships valid PWA manifest and cache-purging service worker', () => {
    const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf8'));
    const sw = fs.readFileSync('public/sw.js', 'utf8');

    expect(manifest.short_name).toBe('arKive');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((ic) => ic.sizes === '512x512')).toBe(true);
    expect(sw).toContain('caches.delete');
    expect(sw).toContain('unregister()');
  });

  it('allows space owner to delete immediately while requiring consensus for other members', () => {
    const sharedSpace = { id: 'space-1', user_id: 'owner-1' };
    const ownersPost = { id: 'p1', user_id: 'owner-1', space_id: 'space-1', is_draft: 0, deleted_at: null };
    const memberPost = { id: 'p2', user_id: 'member-2', space_id: 'space-1', is_draft: 0, deleted_at: null };
    const draftPost = { id: 'p3', user_id: 'member-2', space_id: 'space-1', is_draft: 1, deleted_at: null };

    expect(shouldRequireSharedDeleteConsensus(ownersPost, sharedSpace, 'owner-1')).toBe(false);
    expect(shouldRequireSharedDeleteConsensus(memberPost, sharedSpace, 'owner-1')).toBe(false);
    expect(shouldRequireSharedDeleteConsensus(memberPost, sharedSpace, 'member-2')).toBe(true);
    expect(shouldRequireSharedDeleteConsensus(ownersPost, sharedSpace, 'member-2')).toBe(true);
    expect(shouldRequireSharedDeleteConsensus(draftPost, sharedSpace, 'member-2')).toBe(false);
  });
});
