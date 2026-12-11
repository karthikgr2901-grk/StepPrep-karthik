import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider, TooltipProvider } from '../src/components';
import { AppLayout } from '../src/layouts/AppLayout';
import { notificationsApi } from '../src/api/notificationsApi';
import { syllabusApi } from '../src/api/syllabusApi';
import { notesApi } from '../src/api/notesApi';
import { examsApi } from '../src/api/examsApi';

vi.mock('../src/api/notificationsApi', () => ({
  notificationsApi: { list: vi.fn(), markRead: vi.fn() },
}));
vi.mock('../src/api/syllabusApi', () => ({
  syllabusApi: { listTopics: vi.fn() },
}));
vi.mock('../src/api/notesApi', () => ({
  notesApi: { list: vi.fn() },
}));
vi.mock('../src/api/examsApi', () => ({
  examsApi: { list: vi.fn() },
}));

describe('Floating Glass Shell and Command Palette', () => {
  beforeEach(() => {
    notificationsApi.list.mockResolvedValue({ notifications: [], unreadCount: 0 });
    syllabusApi.listTopics.mockResolvedValue({ topics: [] });
    notesApi.list.mockResolvedValue({ notes: [] });
    examsApi.list.mockResolvedValue({ exams: [] });
  });

  it('renders grouped sidebar sections and opens Ctrl+K command palette', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/app']}>
            <Routes>
              <Route path="/app" element={<AppLayout user={{ name: 'Ananya' }} onLogout={vi.fn()} />}>
                <Route index element={<div>Main Content</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </TooltipProvider>
    );

    const sidebar = screen.getByLabelText('Workspace navigation');
    expect(within(sidebar).getByText('Plan')).toBeInTheDocument();
    expect(within(sidebar).getByText('Learn')).toBeInTheDocument();
    expect(within(sidebar).getByText('Track')).toBeInTheDocument();
    expect(within(sidebar).getByText('Account')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Search topics, notes, and exams/i }));
    expect(await screen.findByLabelText('Global search query')).toBeInTheDocument();
  });
});
