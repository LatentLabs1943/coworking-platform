import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { BookingDialog } from './components/BookingDialog';
import { ReservationPlanner } from './components/ReservationPlanner';
import { App } from './App';
import { eatDate } from './utils';
import type { Resource } from './types';
const resource: Resource = { pid: 'desk-calendar', name: 'Focus desk', type: 'desk', desk_type: 'hot_desk', space_pid: 'space-one', space_name: 'Studio one', hourly_rate: '120.00', status: 'available', capacity: 1, equipment: [] };
const response = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

it('calendar selection uses the full server quote and blocks reserved starts', async () => {
  const day = eatDate(), slots = [{ start: day + 'T09:00', end: day + 'T09:30', available: true }, { start: day + 'T09:30', end: day + 'T10:00', available: false, reason: 'reserved' }];
  const fetcher = vi.fn(async (path: string) => response(path.startsWith('/api/availability/calendar') ? {events:[]} : path.startsWith('/api/availability/week') ? { days: [{ date: day, slots }] } : path.startsWith('/api/availability') ? { slots } : { minutes: 60, total_amount: '120.00' }));
  vi.stubGlobal('fetch', fetcher); const user = userEvent.setup();
  render(<BookingDialog resource={resource} demo onClose={() => {}} onHistory={() => {}} />);
  expect(await screen.findByRole('button', { name: '09:30 reserved' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: '09:00 available' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm reservation' })).toBeEnabled());
  const call = fetcher.mock.calls.find(([path]) => path === '/api/quote'); expect(call).toBeDefined();
  expect(screen.getByLabelText('Start time')).toHaveValue(day + 'T09:00');
});

it('reservation planner opens a booking from the accessible daily time list', async () => {
  const day = new Date(Date.parse(`${eatDate()}T12:00:00Z`) + 8 * 86_400_000).toISOString().slice(0, 10), onBook = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (path: string) => response(path.startsWith('/api/spaces')
    ? { data: [{ resources: [resource] }], current_page: 1, last_page: 1 }
    : { events: [{ start: `${day}T09:00`, end: `${day}T10:00`, state: 'available' }] })));
  const user = userEvent.setup();
  render(<ReservationPlanner onBook={onBook} revision={0} />);
  await user.click(await screen.findByText(/Browse times as a list/));
  fireEvent.change(screen.getByLabelText('Availability date'), { target: { value: day } });
  await user.click(await screen.findByRole('button', { name: /09:30–10:00 available on/ }));
  expect(onBook).toHaveBeenCalledWith(resource, `${day}T09:30`);
});

it('member access to the admin URL does not fetch private administrator data', async () => {
  window.history.replaceState({}, '', '/admin');
  const fetcher = vi.fn(async () => response({ user: { pid: 'member', name: 'Member', role: 'member' }, csrf_token: 'test', demo_catalog: true }));
  vi.stubGlobal('fetch', fetcher); render(<App />);
  expect(await screen.findByRole('heading', { name: 'Administrator access required.' })).toBeVisible();
  expect(fetcher.mock.calls).toHaveLength(1);
  expect(screen.queryByRole('navigation', { name: 'Administrator navigation' })).not.toBeInTheDocument();
});

it('administrator people management opens in the dedicated dashboard without a modal', async () => {
  window.history.replaceState({}, '', '/admin');
  vi.stubGlobal('fetch', vi.fn(async (path: string) => response(path === '/bootstrap' ? { user: { pid: 'admin', name: 'Owner', role: 'admin' }, csrf_token: 'test', demo_catalog: true } : { data: [], current_page: 1, last_page: 1 })));
  const user = userEvent.setup(); render(<App />);
  await user.click(await screen.findByRole('button', { name: 'People & roles' }));
  expect(await screen.findByRole('heading', { name: 'People behind the work.' })).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('landing navigation changes the URL and responds to browser history', async () => {
  vi.stubGlobal('fetch', vi.fn(async (path: string) => response(path === '/bootstrap' ? { user: null, csrf_token: 'test', demo_catalog: true } : { data: [], current_page: 1, last_page: 1 })));
  const user = userEvent.setup(); render(<App />);
  await user.click(await screen.findByRole('button', { name: 'Find your workspace' }));
  expect(location.pathname).toBe('/spaces');
  window.history.replaceState({}, '', '/'); fireEvent.popState(window);
  expect(await screen.findByRole('heading', { name: /Good work/ })).toBeVisible();
});
