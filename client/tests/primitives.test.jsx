import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { Button, Modal, TabsRoot, TabsList, TabsTrigger, TabsContent } from '../src/components';

describe('Radix & Glass UI Primitives', () => {
  it('renders Button variants and handles click', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <Button variant="primary" onClick={onClick}>
        Generate plan
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Generate plan' });
    expect(btn).toHaveClass('sp-btn--primary');
    await user.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('opens Radix Dialog Modal and closes on Escape', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal isOpen onClose={onClose} title="Add subject">
        <p>Dialog body</p>
      </Modal>
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Add subject')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches content via Radix Tabs', async () => {
    const user = userEvent.setup();
    render(
      <TabsRoot defaultValue="one">
        <TabsList>
          <TabsTrigger value="one">Tab One</TabsTrigger>
          <TabsTrigger value="two">Tab Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">Panel One</TabsContent>
        <TabsContent value="two">Panel Two</TabsContent>
      </TabsRoot>
    );
    expect(screen.getByText('Panel One')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Tab Two' }));
    expect(screen.getByText('Panel Two')).toBeInTheDocument();
  });
});
