import { render, screen } from '@testing-library/react';
import { SkeletonLines, EmptyState } from '../src/components';

describe('Foundation UI components', () => {
  it('renders skeleton lines with aria-busy', () => {
    render(<SkeletonLines count={3} />);
    expect(screen.getByLabelText('Loading content')).toHaveAttribute('aria-busy', 'true');
  });

  it('renders EmptyState title and description', () => {
    render(<EmptyState title="No exams yet" description="Add your first exam to begin." />);
    expect(screen.getByText('No exams yet')).toBeInTheDocument();
    expect(screen.getByText('Add your first exam to begin.')).toBeInTheDocument();
  });
});
