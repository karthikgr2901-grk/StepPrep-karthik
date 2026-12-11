import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { GlassSurface } from '../src/components/ui/Glass';
import { StudyTrailBackdrop } from '../src/components/ui/StudyTrailBackdrop';

describe('Liquid glass system and fallbacks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders clear, base, and dense glass levels', () => {
    const { rerender } = render(<GlassSurface level="clear">Nav</GlassSurface>);
    expect(screen.getByText('Nav')).toHaveClass('sp-glass-clear');

    rerender(<GlassSurface level="base">Card</GlassSurface>);
    expect(screen.getByText('Card')).toHaveClass('sp-glass');

    rerender(<GlassSurface level="dense">Table</GlassSurface>);
    expect(screen.getByText('Table')).toHaveClass('sp-glass-dense');
  });

  it('applies glass-fallback class when backdrop-filter is unsupported', () => {
    vi.stubGlobal('CSS', { supports: () => false });
    render(<GlassSurface level="base">Fallback Card</GlassSurface>);
    expect(screen.getByText('Fallback Card')).toHaveClass('glass-fallback');
  });

  it('renders the fixed study trail SVG backdrop with refraction filter', () => {
    const { container } = render(<StudyTrailBackdrop />);
    expect(container.querySelector('#sp-liquid-refract')).toBeInTheDocument();
    expect(container.querySelector('.sp-trail-backdrop')).toBeInTheDocument();
  });
});
