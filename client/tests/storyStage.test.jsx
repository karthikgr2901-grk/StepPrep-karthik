import { describe, it, expect, beforeAll } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StoryStage from '../src/features/landing/StoryStage';
import { TooltipProvider } from '../src/components';

beforeAll(() => {
  // jsdom has no matchMedia: report "prefers-reduced-motion: reduce" so the cross-fade path is exercised.
  window.matchMedia = (query) => ({
    matches: /reduce/.test(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  Element.prototype.scrollIntoView = () => {};
});

const renderStage = () =>
  render(
    <MemoryRouter>
      <TooltipProvider>
        <StoryStage />
      </TooltipProvider>
    </MemoryRouter>
  );

describe('StoryStage with reduced motion / no 3D', () => {
  it('shows the tablet demo directly with all four feature tabs', () => {
    renderStage();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Smart Plan', 'Exam Timetable', 'Dashboard', 'Library & AI']);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('grid')).toBeTruthy();
  });

  it('switches tabs by click and keyboard', () => {
    renderStage();
    fireEvent.click(screen.getByRole('tab', { name: 'Library & AI' }));
    expect(screen.getByText(/Explain Laplace transforms/)).toBeTruthy();
    const tablist = screen.getByRole('tablist');
    fireEvent.keyDown(tablist, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Dashboard' }).getAttribute('aria-selected')).toBe('true');
  });

  it('offers the notebook story back, and has no duplicate auth buttons', () => {
    renderStage();
    expect(screen.queryByText('Log in')).toBeNull();
    expect(screen.queryByRole('link', { name: /Create account/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show the notebook story' }));
    expect(screen.getByRole('button', { name: 'Next page' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Page 1 of 8');
  });
});
