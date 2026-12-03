import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { AdminDialog } from './components/AdminDialog';
import { MaintenanceDialog } from './components/MaintenanceDialog';
import { PassBooking } from './components/PassBooking';
import { WeeklyAvailability } from './components/WeeklyAvailability';
import type { Resource } from './types';
import { eatDate } from './utils';

const resource: Resource = { pid: 'desk-1', name: 'Focus desk', type: 'desk', desk_type: 'hot_desk', space_pid: 'space-1', space_name: 'The Workshop', hourly_rate: '150.00', daily_rate: '800.00', monthly_rate: '12000.00', status: 'available', capacity: 1, equipment: [] };
const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const admin = { pid: 'admin-1', name: 'Administrator', email: 'admin@example.test', role: 'admin' as const };

it('shows maintenance in the weekly summary and chooses an available day without booking it', async () => {
  const chosen = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => response({ days: [{ date: eatDate(), slots: [{ start: eatDate() + 'T09:00', available: true }, { start: eatDate() + 'T09:30', available: false, reason: 'maintenance' }] }] })));
  const user = userEvent.setup(); render(<WeeklyAvailability resource={resource} date={eatDate()} onChoose={chosen} />);
  await user.click(await screen.findByRole('button', { name: 'Choose ' + eatDate() })); expect(chosen).toHaveBeenCalledWith(eatDate(), eatDate() + 'T09:00'); expect(screen.getByText(/1 maintenance/)).toBeVisible();
});

it('invalidates a desk-pass quote when the start date changes', async () => {
  const pending: ((value: Response) => void)[] = [];
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => pending.push(resolve))));
  render(<PassBooking resource={resource} basis="day" demo onHistory={() => {}} />);
  fireEvent.change(screen.getByLabelText('Pass start date'), { target: { value: '2027-01-03' } });
  await waitFor(() => expect(pending).toHaveLength(2));
  await act(async () => { pending[0](response({ total_amount: '800.00', start_datetime: eatDate() + 'T08:00', end_datetime: eatDate() + 'T19:00' })); });
  expect(screen.getByRole('button', { name: 'Confirm day pass' })).toBeDisabled();
  await act(async () => { pending[1](response({ total_amount: '800.00', start_datetime: '2027-01-03T08:00', end_datetime: '2027-01-03T19:00' })); });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm day pass' })).toBeEnabled());
});

it('creates a pass using only the quoted intent and shows its reservation reference', async () => {
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/pass-quote') return response({ total_amount: '800.00', start_datetime: eatDate() + 'T08:00', end_datetime: eatDate() + 'T19:00' });
    const data = JSON.parse(String(init?.body)); expect(data.rate_basis).toBe('day'); expect(data).not.toHaveProperty('total_amount'); expect(data.request_key).toMatch(/^[\da-f-]{36}$/);
    return response({ ...data, resource, start_datetime: eatDate() + 'T08:00', end_datetime: eatDate() + 'T19:00', total_amount: '800.00', booking_reference: 'PASS-TEST' });
  }); vi.stubGlobal('fetch', fetcher);
  const user = userEvent.setup(); render(<PassBooking resource={resource} basis="day" demo onHistory={() => {}} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm day pass' })).toBeEnabled()); await user.click(screen.getByRole('button', { name: 'Confirm day pass' }));
  expect(await screen.findByText('Your desk pass is booked.')).toBeVisible(); expect(screen.getByText('Reference: PASS-TEST')).toBeVisible();
});

it('requires a second action before cancelling scheduled maintenance', async () => {
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => response(init?.method === 'POST' ? {} : [{ pid: 'maintenance-1', starts_at: '2027-01-03T08:00', ends_at: '2027-01-03T10:00', reason: 'Private inspection', cancelled_at: null }]));
  vi.stubGlobal('fetch', fetcher); const user = userEvent.setup(); render(<MaintenanceDialog resource={resource} onClose={() => {}} onChanged={() => {}} />);
  await user.click(await screen.findByRole('button', { name: 'Cancel maintenance' })); expect(fetcher.mock.calls.filter(call => call[1]?.method === 'POST')).toHaveLength(0);
  await user.click(screen.getByRole('button', { name: 'Confirm reopening' })); await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/maintenance/maintenance-1/cancel', expect.objectContaining({ method: 'POST' })));
});

it('requires current administrator credentials for an explicit role change', async () => {
  const target = { pid: 'member-1', name: 'Member', email: 'member@example.test', role: 'member' };
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => response(init?.method === 'PATCH' ? {} : { data: [admin, target], current_page: 1, last_page: 1 }));
  vi.stubGlobal('fetch', fetcher); const user = userEvent.setup(); render(<AdminDialog mode="accounts" user={admin} onClose={() => {}} onChanged={() => {}} />);
  expect(await screen.findByRole('button', { name: 'Your account' })).toBeDisabled(); await user.click(screen.getByRole('button', { name: 'Change role' }));
  await user.selectOptions(screen.getByLabelText('Role'), 'space_manager'); await user.type(screen.getByLabelText('Your current administrator password'), 'confirmed-password');
  await user.click(screen.getByRole('button', { name: 'Confirm role change' }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/admin/users/member-1', expect.objectContaining({ method: 'PATCH' })));
  const data = JSON.parse(String(fetcher.mock.calls.find(call => call[1]?.method === 'PATCH')?.[1]?.body)); expect(data).toEqual({ role: 'space_manager', current_password: 'confirmed-password' });
});

it('describes provider acceptance accurately and keeps live retries disabled without setup', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => response({ enabled: false, data: [{ pid: 'mail-1', recipient: 'member@example.test', event: 'confirmed', status: 'failed', attempts: 1, reference: 'CW-TEST' }], current_page: 1, last_page: 1 })));
  render(<AdminDialog mode="mail" user={admin} onClose={() => {}} onChanged={() => {}} />);
  expect(await screen.findByRole('button', { name: 'Retry delivery' })).toBeDisabled(); expect(within(screen.getByRole('dialog')).getByText(/Live email is disabled/)).toBeVisible();
});
