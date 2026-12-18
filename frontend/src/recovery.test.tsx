import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { RecoveryBoundary } from './components/RecoveryBoundary';

it('contains a calendar failure while leaving the reservation form usable and hides error details', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  function Broken(): never { throw new Error('synthetic private request details'); }
  render(<><RecoveryBoundary calendar><Broken /></RecoveryBoundary><label>Start time<input /></label></>);
  expect(screen.getByRole('alert')).toHaveTextContent('The calendar could not open.');
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible();
  expect(screen.getByLabelText('Start time')).toBeEnabled();
  expect(screen.queryByText(/synthetic private/)).not.toBeInTheDocument();
});
