import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ErrorBoundary from '../components/ErrorBoundary';
import Home from '../pages/Home';
import { invalidateFeedCache } from '../utils/scrollAndCache';

const mockApiGetPosts = vi.fn();
const mockApiGetPinnedPosts = vi.fn();
const mockApiGetTags = vi.fn();
const mockApiGetSpaces = vi.fn();
const mockApiGetOnThisDayPosts = vi.fn();
const mockApiGetMomentum = vi.fn();
const mockApiCreatePost = vi.fn();

const stableUser = { id: 'user-1', email: 'demo@example.com' };
const stableProfile = { id: 'user-1', username: 'demouser', preferences: {} };

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: stableUser,
    profile: stableProfile,
    biometricEnabled: false,
  }),
}));

vi.mock('../api', () => ({
  apiGetPosts: (...args) => mockApiGetPosts(...args),
  apiGetPinnedPosts: (...args) => mockApiGetPinnedPosts(...args),
  apiGetTags: (...args) => mockApiGetTags(...args),
  apiGetSpaces: (...args) => mockApiGetSpaces(...args),
  apiGetOnThisDayPosts: (...args) => mockApiGetOnThisDayPosts(...args),
  apiGetMomentum: (...args) => mockApiGetMomentum(...args),
  apiCreatePost: (...args) => mockApiCreatePost(...args),
  apiBulkPosts: vi.fn(),
}));

describe('Home feed render safety', () => {
  beforeEach(() => {
    invalidateFeedCache();
    window.IntersectionObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    };
    mockApiGetPosts.mockReset().mockResolvedValue({ posts: [], hasMore: false });
    mockApiGetPinnedPosts.mockReset().mockResolvedValue({ posts: [] });
    mockApiGetTags.mockReset().mockResolvedValue({ tags: [] });
    mockApiGetSpaces.mockReset().mockResolvedValue({ owned: [], shared: [] });
    mockApiGetOnThisDayPosts.mockReset().mockResolvedValue({ posts: [] });
    mockApiGetMomentum.mockReset().mockResolvedValue({ currentStreak: 0, monthEntries: 0, last7: [] });
    mockApiCreatePost.mockReset();
  });

  it('mounts Home without TDZ ReferenceError inside ErrorBoundary', async () => {
    render(
      <ErrorBoundary>
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      </ErrorBoundary>
    );

    expect(screen.queryByText(/A page slipped out of place/i)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'No posts yet' })).toBeInTheDocument();
    });
  });

  it('renders loaded entries, tags, and quick thought bar cleanly', async () => {
    mockApiGetPosts.mockResolvedValueOnce({
      posts: [
        {
          id: 'post-1',
          user_id: 'user-1',
          title: 'Evening reflection',
          subtitle: 'Rain on the window',
          body: '<p>Tea and quiet notes.</p>',
          created_at: '2026-12-20T12:00:00.000Z',
          date_tag: '2026-12-20',
          post_tags: [],
        },
      ],
      hasMore: false,
    });

    render(
      <ErrorBoundary>
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      </ErrorBoundary>
    );

    await waitFor(() => {
      expect(screen.getByText('Evening reflection')).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText(/Quick thought for today/i)).toBeInTheDocument();
  });
});
