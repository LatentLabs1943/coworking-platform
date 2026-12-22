import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { AvailabilityList } from './components/AvailabilityList';
import type { CalendarInterval } from './components/AvailabilityCalendar';

const day = '2026-12-23';
const intervals: CalendarInterval[] = [
  { start: `${day}T09:00`, end: `${day}T10:00`, state: 'available' },
  { start: `${day}T10:00`, end: `${day}T11:00`, state: 'reserved' },
  { start: `${day}T11:00`, end: `${day}T11:30`, state: 'maintenance' },
  { start: `${day}T11:30`, end: `${day}T12:00`, state: 'elapsed' },
];

it('offers keyboard-ready half-hour starts and readable booked intervals for one date', async () => {
  const onChoose = vi.fn();
  const user = userEvent.setup();
  render(<AvailabilityList day={day} intervals={intervals} busy={false} disabled={false} minDate={day} maxDate="2027-03-23" onDayChange={vi.fn()} onChoose={onChoose} />);
  await user.tab();
  expect(screen.getByText(/Browse times as a list/)).toHaveFocus();
  // jsdom does not implement the native summary Enter toggle.
  await user.click(screen.getByText(/Browse times as a list/));
  expect(screen.getByRole('status')).toHaveTextContent('2 available start times on Wednesday, 23 December 2026.');
  expect(screen.getByText('10:00–11:00 · Booked')).toBeVisible();
  expect(screen.getByText('11:00–11:30 · Maintenance')).toBeVisible();
  expect(screen.getByText('11:30–12:00 · Past time')).toBeVisible();
  await user.tab();
  expect(screen.getByLabelText('Availability date')).toHaveFocus();
  await user.tab();
  await user.tab();
  expect(screen.getByRole('button', { name: '09:30–10:00 available on Wednesday, 23 December 2026' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(onChoose).toHaveBeenCalledWith(day, `${day}T09:30`);
});

it('allows a date change and prevents selection while disabled or loading', async () => {
  const onChoose = vi.fn(), onDayChange = vi.fn();
  const user = userEvent.setup();
  const { rerender } = render(<AvailabilityList day={day} intervals={intervals} busy={false} disabled={true} minDate={day} maxDate="2027-03-23" onDayChange={onDayChange} onChoose={onChoose} />);
  await user.click(screen.getByText(/Browse times as a list/));
  expect(screen.getByRole('button', { name: /09:00–09:30 available/ })).toBeDisabled();
  expect(screen.getByLabelText('Availability date')).toBeDisabled();
  rerender(<AvailabilityList day={day} intervals={[]} busy={true} disabled={false} minDate={day} maxDate="2027-03-23" onDayChange={onDayChange} onChoose={onChoose} />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading times…');
  expect(screen.queryByRole('button', { name: /09:00–09:30 available/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Availability date'), { target: { value: '2026-12-24' } });
  expect(onDayChange).toHaveBeenCalledWith('2026-12-24');
  expect(onChoose).not.toHaveBeenCalled();
  rerender(<AvailabilityList day={day} intervals={[]} busy={false} error="Network unavailable" disabled={false} minDate={day} maxDate="2027-03-23" onDayChange={onDayChange} onChoose={onChoose} />);
  expect(screen.getByRole('status')).toHaveTextContent('Times could not be loaded');
  expect(screen.queryByText(/No opening hours/)).not.toBeInTheDocument();
});
