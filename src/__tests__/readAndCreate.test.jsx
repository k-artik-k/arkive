import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ReadPost from '../pages/ReadPost';

const mockNavigate = vi.fn();
const mockApiGetPost = vi.fn();
const mockApiRespondDelete = vi.fn();
const mockApiDeletePost = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'owner-1', email: 'owner@example.com' },
    profile: { id: 'owner-1', username: 'owner' },
  }),
}));

vi.mock('../api', () => ({
  apiAddComment: vi.fn(),
  apiDeleteComment: vi.fn(),
  apiDeletePost: (...args) => mockApiDeletePost(...args),
  apiGetPost: (...args) => mockApiGetPost(...args),
  apiGetPostEditors: vi.fn().mockResolvedValue({ members: [], editor_ids: [] }),
  apiGetPostIds: vi.fn().mockResolvedValue({ ids: ['p-shared'] }),
  apiGetLinkCandidates: vi.fn().mockResolvedValue({ posts: [] }),
  apiRecoverPost: vi.fn(),
  apiRespondDeleteRequest: (...args) => mockApiRespondDelete(...args),
  apiToggleReaction: vi.fn(),
  apiUpdatePost: vi.fn(),
  apiUpdatePostEditors: vi.fn(),
  apiUploadMedia: vi.fn(),
}));

describe('ReadPost shared collaboration and delete flows', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockApiGetPost.mockReset();
    mockApiRespondDelete.mockReset();
    mockApiDeletePost.mockReset();
  });

  it('shows pending delete request banner and sends approve decision', async () => {
    const user = userEvent.setup();
    mockApiGetPost.mockResolvedValue({
      post: {
        id: 'p-shared',
        user_id: 'member-2',
        space_id: 'space-1',
        space_role: 'owner',
        title: 'Shared Field Note',
        subtitle: 'Evening recap',
        body: '<p>Notes from the evening walk.</p>',
        created_at: '2026-12-20T12:00:00.000Z',
        is_draft: false,
        can_edit: true,
        can_manage_editors: true,
        reactions: [],
        comments: [],
        backlinks: [],
        editors: [],
        post_tags: [],
        spaces: { id: 'space-1', name: 'Dinacharya', user_id: 'owner-1' },
        delete_request: {
          id: 'req-1',
          post_id: 'p-shared',
          status: 'pending',
          requested_by: 'member-2',
          requester: { id: 'member-2', username: 'maya' },
          approved_count: 1,
          required_count: 2,
          pending_users: [{ id: 'owner-1', username: 'owner' }],
          my_vote: null,
          can_vote: true,
          can_cancel: false,
        },
      },
    });
    mockApiRespondDelete.mockResolvedValue({ ok: true, deleted: true, status: 'approved', delete_request: null });

    render(
      <MemoryRouter initialEntries={['/post/p-shared']}>
        <Routes>
          <Route path="/post/:id" element={<ReadPost />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Pending delete approval' })).toBeInTheDocument();
    });
    expect(screen.getByText(/Delete requested by @maya/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Accept Delete' }));
    await waitFor(() => {
      expect(mockApiRespondDelete).toHaveBeenCalledWith('p-shared', 'approve');
      expect(mockNavigate).toHaveBeenCalledWith('/space/space-1');
    });
  });

  it('lets space owner remove a member post immediately with accurate confirmation copy', async () => {
    const user = userEvent.setup();
    mockApiGetPost.mockResolvedValue({
      post: {
        id: 'p-shared-2',
        user_id: 'member-2',
        space_id: 'space-1',
        space_role: 'owner',
        title: 'Contributor Entry',
        subtitle: '',
        body: '<p>Shared entry content.</p>',
        created_at: '2026-12-21T12:00:00.000Z',
        is_draft: false,
        can_edit: true,
        can_manage_editors: true,
        reactions: [],
        comments: [],
        backlinks: [],
        editors: [],
        post_tags: [],
        spaces: { id: 'space-1', name: 'Dinacharya', user_id: 'owner-1' },
        delete_request: null,
      },
    });
    mockApiDeletePost.mockResolvedValue({ ok: true, removed_from_space: true });

    render(
      <MemoryRouter initialEntries={['/post/p-shared-2']}>
        <Routes>
          <Route path="/post/:id" element={<ReadPost />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Contributor Entry' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Post actions' }));
    await user.click(screen.getByRole('button', { name: 'Delete Post' }));

    expect(screen.getByText(/Remove this entry from your space immediately/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Post' }));

    await waitFor(() => {
      expect(mockApiDeletePost).toHaveBeenCalledWith('p-shared-2');
      expect(mockNavigate).toHaveBeenCalledWith('/space/space-1');
    });
  });
});
