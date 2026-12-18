import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import axe from 'axe-core';
import { FeedbackDialog } from './components/Feedback';
import { Landing } from './components/Landing';
import type { Booking } from './types';

// jsdom has no layout engine: contrast and actual keyboard/viewport behavior need browser checks.
const options = { rules: { 'color-contrast': { enabled: false } } };
it('landing content has named controls and a coherent heading structure', async () => {
  const { container } = render(<main><Landing demo onExplore={vi.fn()} onSignIn={vi.fn()} /></main>);
  expect((await axe.run(container, options)).violations).toEqual([]);
});
it('feedback consent controls and native modal are labelled for assistive technology', async () => {
  const booking = { pid: 'test', resource: { name: 'Test desk', space_name: 'Test studio' } } as Booking;
  render(<FeedbackDialog booking={booking} onClose={vi.fn()} onSaved={vi.fn()} />);
  const dialog = screen.getByRole('dialog');
  expect((await axe.run(dialog, options)).violations).toEqual([]);
});
