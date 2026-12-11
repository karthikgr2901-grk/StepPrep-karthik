import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ToastProvider } from '../src/components';
import SubjectSyllabusPage from '../src/pages/SubjectSyllabusPage';
import { syllabusApi } from '../src/api/syllabusApi';

vi.mock('../src/api/syllabusApi', () => ({
  syllabusApi: {
    getSubjectGraph: vi.fn(),
    updateTopic: vi.fn(),
  },
}));

describe('SubjectSyllabusPage', () => {
  it('renders syllabus units and updates topic status', async () => {
    syllabusApi.getSubjectGraph.mockResolvedValue({
      subject: { _id: 'sub1', name: 'Physics', code: 'PHY101', colorTag: 'teal' },
      units: [{ _id: 'u1', title: 'Unit 1: Mechanics', order: 0 }],
      topics: [
        {
          _id: 't1',
          unit: 'u1',
          title: 'Kinematics',
          status: 'not_started',
          estimatedHours: 3,
          weightage: 15,
          confidence: 3,
          importance: 'must-know',
          prerequisites: [],
          order: 0,
        },
      ],
      edges: [],
      suggestions: [],
    });

    syllabusApi.updateTopic.mockResolvedValue({
      topic: {
        _id: 't1',
        unit: 'u1',
        title: 'Kinematics',
        status: 'studied',
        estimatedHours: 3,
        weightage: 15,
        confidence: 3,
        importance: 'must-know',
        prerequisites: [],
        order: 0,
      },
    });

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/app/subjects/sub1']}>
          <Routes>
            <Route path="/app/subjects/:id" element={<SubjectSyllabusPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    );

    expect(await screen.findByText('Kinematics')).toBeInTheDocument();
    const statusSelect = screen.getByLabelText('Status for Kinematics');
    await user.selectOptions(statusSelect, 'studied');

    await waitFor(() => {
      expect(syllabusApi.updateTopic).toHaveBeenCalledWith('t1', { status: 'studied' });
    });
  });
});
