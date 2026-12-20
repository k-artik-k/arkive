import { it, vi, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../App';

it('renders the home feed when opening Arkive with a signed-in session', async () => {
  const profile = { id: 'test', username: 'tester', preferences: {} };
  vi.stubGlobal('fetch', async () => Response.json({
    user: { id: profile.id }, profile, posts: [], tags: [], spaces: [], hasMore: false,
  }));
  try {
    render(<App />);
    const heading = await screen.findByRole('heading', { name: 'No posts yet' }, { timeout: 3000 });
    expect(heading).toBeInTheDocument();
  } finally {
    vi.unstubAllGlobals();
  }
});
