import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider } from '../src/components';
import { AuthProvider } from '../src/features/auth/AuthContext';
import PlanPage from '../src/pages/PlanPage';
import { authApi } from '../src/api/authApi';
import { plansApi } from '../src/api/plansApi';

vi.mock('../src/api/authApi', () => ({
  authApi: {
    me: vi.fn(),
  },
}));

vi.mock('../src/api/plansApi', () => ({
  plansApi: {
    getActive: vi.fn(),
    generate: vi.fn(),
    reschedule: vi.fn(),
    patchSession: vi.fn(),
  },
}));

describe('PlanPage states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authApi.me.mockResolvedValue({
      user: { name: 'Student', blackoutDates: [], onboardingCompleted: true },
    });
  });

  it('shows skeleton while loading then renders scheduled sessions', async () => {
    plansApi.getActive.mockResolvedValue({
      plan: { version: 1, generatedAt: '2027-04-01T10:00:00Z' },
      sessions: [
        {
          _id: 's1',
          dateKey: '2027-04-01',
          startTime: '17:00',
          durationMin: 50,
          type: 'learn',
          status: 'planned',
          locked: false,
          topic: { title: 'Graph Traversal' },
          subject: { name: 'Algorithms' },
        },
      ],
      atRiskReport: [],
      workloadWarnings: [],
      missedCount: 0,
    });

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <PlanPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(screen.getByLabelText('Loading content')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Graph Traversal')).toBeInTheDocument();
    });
  });

  it('shows error state with retry button when plan load fails', async () => {
    plansApi.getActive.mockRejectedValue(new Error('Database unavailable'));

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <PlanPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(await screen.findByText('Could not load study plan')).toBeInTheDocument();
    expect(screen.getByText('Database unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
