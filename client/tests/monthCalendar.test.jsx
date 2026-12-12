import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { PlanViewer } from '../src/features/planner/PlanViewer';

const mk = (id, dateKey, startTime, extra = {}) => ({
  _id: id,
  dateKey,
  startTime,
  durationMin: 50,
  type: 'learn',
  status: 'planned',
  topic: { title: `Topic ${id}` },
  subject: { name: 'Calculus' },
  ...extra,
});

const sessions = [
  mk('a', '2026-12-12', '17:00'),
  mk('b', '2026-12-12', '18:00'),
  mk('c', '2026-12-12', '19:00'),
  mk('d', '2026-12-12', '20:00', { type: 'revise' }),
  mk('e', '2026-12-12', '21:00'),
  mk('f', '2026-12-14', '17:00'),
];
const exams = [{ dateKey: '2026-12-29', title: 'Final', revisionDays: 3 }];

function open() {
  render(<PlanViewer sessions={sessions} exams={exams} initialDate="2026-12-12" initialView="calendar" readOnly />);
}

describe('Month calendar', () => {
  it('renders a real 7-column grid with accessible roles', () => {
    open();
    const grid = screen.getByRole('grid');
    expect(within(grid).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    const cells = within(grid).getAllByRole('gridcell');
    expect(cells.length % 7).toBe(0);
    expect(cells.length).toBeGreaterThanOrEqual(35);
    expect(screen.getByText('December 2026')).toBeTruthy();
  });

  it('labels each day and shows +N more beyond 3 sessions', () => {
    open();
    expect(screen.getByRole('gridcell', { name: /Saturday 12 December, 5 sessions/ })).toBeTruthy();
    expect(screen.getByText('+2 more')).toBeTruthy();
    expect(screen.getByRole('gridcell', { name: /Monday 14 December, 1 session/ })).toBeTruthy();
  });

  it('marks exam days and the revision window', () => {
    open();
    const exam = screen.getByRole('gridcell', { name: /Tuesday 29 December.*exam: Final/ });
    expect(exam.className).toContain('is-exam');
    const asc = screen.getByRole('gridcell', { name: /Monday 28 December.*final ascent/ });
    expect(asc.className).toContain('is-ascent');
  });

  it('moves between days with the arrow keys and opens a day on Enter', () => {
    open();
    const day12 = screen.getByRole('gridcell', { name: /Saturday 12 December/ });
    day12.focus();
    fireEvent.keyDown(day12, { key: 'ArrowRight' });
    const day13 = screen.getByRole('gridcell', { name: /Sunday 13 December/ });
    expect(day13.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(day13, { key: 'ArrowRight' });
    const day14 = screen.getByRole('gridcell', { name: /Monday 14 December/ });
    fireEvent.keyDown(day14, { key: 'Enter' });
    expect(screen.getByLabelText(/Sessions on Monday 14 December/)).toBeTruthy();
  });

  it('shows the selected day in the side panel on click', () => {
    open();
    fireEvent.click(screen.getByRole('gridcell', { name: /Saturday 12 December/ }));
    const panel = screen.getByLabelText(/Sessions on Saturday 12 December/);
    expect(within(panel).getAllByText(/Topic/).length).toBe(5);
  });

  it('week and agenda views still render', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Week view' }));
    expect(document.querySelector('.sp-plan-week')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Agenda view' }));
    expect(screen.getByText(/2026-12-12 \(Saturday\)/)).toBeTruthy();
  });
});
