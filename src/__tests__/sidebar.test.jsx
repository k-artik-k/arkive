import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const apiMocks = vi.hoisted(() => ({
  apiGetSpaces: vi.fn(),
  apiGetPeople: vi.fn(),
  apiCreateSpace: vi.fn(),
}));

vi.mock('../api', () => apiMocks);
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me-1' } }),
}));

import Sidebar from '../components/Sidebar';

describe('Sidebar shared space owner pill', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the space owner name in the pill instead of "shared" when provided', async () => {
    apiMocks.apiGetSpaces.mockResolvedValue({
      owned: [],
      shared: [
        {
          id: 'sp-shared-1',
          user_id: 'owner-1',
          name: 'Dinacharya',
          icon: '',
          show_in_menu: true,
          hidden: false,
          unread_count: 0,
          pending_delete_count: 0,
          owner_username: 'kartik',
          owner_display_name: 'Kartik',
        },
        {
          id: 'sp-shared-2',
          user_id: 'owner-2',
          name: 'Travel Log',
          icon: '',
          show_in_menu: true,
          hidden: false,
          unread_count: 0,
          pending_delete_count: 0,
          owner_username: 'maya_chen',
        },
      ],
    });
    apiMocks.apiGetPeople.mockResolvedValue({ people: [] });

    render(
      <MemoryRouter>
        <Sidebar collapsed={false} />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Dinacharya')).toBeInTheDocument());
    expect(screen.getByText('Kartik')).toBeInTheDocument();
    expect(screen.getByText('maya_chen')).toBeInTheDocument();
    expect(screen.queryByText('shared')).not.toBeInTheDocument();
    expect(screen.getByTitle('Dinacharya (shared by Kartik)')).toBeInTheDocument();
    expect(screen.getByTitle('Travel Log (shared by maya_chen)')).toBeInTheDocument();
  });
});
