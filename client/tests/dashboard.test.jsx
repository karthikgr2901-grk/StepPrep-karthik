import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider, TooltipProvider } from '../src/components';
import { AuthProvider } from '../src/features/auth/AuthContext';
import DashboardPage from '../src/pages/DashboardPage';
import { authApi } from '../src/api/authApi';
import { examsApi } from '../src/api/examsApi';
import { plansApi } from '../src/api/plansApi';
import { syllabusApi } from '../src/api/syllabusApi';
import { analyticsApi } from '../src/api/analyticsApi';
import { notesApi } from '../src/api/notesApi';
import { apiClient } from '../src/api/client';

vi.mock('../src/api/authApi', () => ({ authApi: { me: vi.fn() } }));
vi.mock('../src/api/examsApi', () => ({ examsApi: { list: vi.fn() } }));
vi.mock('../src/api/plansApi', () => ({ plansApi: { getActive: vi.fn(), generate: vi.fn(), addExtraRevision: vi.fn() } }));
vi.mock('../src/api/syllabusApi', () => ({ syllabusApi: { listTopics: vi.fn(), bulkStatus: vi.fn() } }));
vi.mock('../src/api/analyticsApi', () => ({
  analyticsApi: { overview: vi.fn(), topics: vi.fn(), time: vi.fn(), readiness: vi.fn() },
}));
vi.mock('../src/api/notesApi', () => ({ notesApi: { list: vi.fn() } }));
vi.mock('../src/api/client', () => ({
  apiClient: { get: vi.fn() },
  unwrap: (r) => r.data?.data,
}));

describe('Nine-Widget Study Trail Dashboard', () => {
  it('renders greeting sentence, readiness 0 explanation, and all core widgets with real data', async () => {
    authApi.me.mockResolvedValue({ user: { name: 'Ananya', onboardingCompleted: true } });
    examsApi.list.mockResolvedValue({
      exams: [
        {
          _id: 'ex1',
          title: 'Physics IA',
          dateKey: '2027-01-10',
          startTime: '09:00',
          daysLeft: 12,
          targetMarks: 85,
          maxMarks: 100,
          subject: { _id: 'sub1', name: 'Physics', colorTag: 'teal' },
        },
      ],
    });
    plansApi.getActive.mockResolvedValue({
      plan: { version: 1 },
      sessions: [],
      atRiskReport: [],
    });
    syllabusApi.listTopics.mockResolvedValue({ topics: [] });
    apiClient.get.mockResolvedValue({ data: { data: { units: [] } } });
    analyticsApi.overview.mockResolvedValue({ heatmap: [], streakDays: 0 });
    analyticsApi.topics.mockResolvedValue({ weakAreas: [] });
    analyticsApi.time.mockResolvedValue({ weeklyComparison: [] });
    analyticsApi.readiness.mockResolvedValue({
      exams: [
        {
          examId: 'ex1',
          readinessScore: 0,
          inputs: { weightedCoverage: 0, weightedConfidence: 0, recentTestPerformance: 0, revisionCompletion: 0 },
        },
      ],
    });
    notesApi.list.mockResolvedValue({ notes: [] });

    render(
      <TooltipProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter>
              <DashboardPage />
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </TooltipProvider>
    );

    expect(await screen.findByText(/Physics IA is in 12 day\(s\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Readiness is 0\/100:/i)).toBeInTheDocument();
    expect(screen.getByText("Today's queue")).toBeInTheDocument();
    expect(screen.getByText('This week')).toBeInTheDocument();
    expect(screen.getByText('Weak topics')).toBeInTheDocument();
    expect(screen.getByText('Revision due')).toBeInTheDocument();
    expect(screen.getByText('Prerequisite trail')).toBeInTheDocument();
    expect(screen.getByText('Consistency (12 weeks)')).toBeInTheDocument();
    expect(screen.getByText('Recent notes')).toBeInTheDocument();
    expect(screen.getByText('Upcoming exams')).toBeInTheDocument();
  });
});
