import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { BookingDialog } from './components/BookingDialog';
import { ResourceForm, SpaceForm, TaxonomyDialog } from './components/StudioForms';
import type { Booking, Resource, Space } from './types';
import { eatDate } from './utils';

const resource: Resource = { pid: 'desk-1', name: 'Focus desk', type: 'desk', desk_type: 'hot_desk', space_pid: 'space-1', space_name: 'The Workshop', hourly_rate: '150.00', status: 'available', capacity: 1, equipment: [] };
const space: Space = { pid: 'space-1', name: 'The Workshop', location: 'Bole', description: 'Room for good work.', status: 'active', opening_hours: { monday: [{ open: '08:00', close: '12:00' }, { open: '13:00', close: '18:00' }] }, email: null, phone: null, website: null, can_manage: false, manager_pid: 'manager-1', amenities: [], resources: [resource] };
const member = { pid: 'member-1', name: 'Test member', email: 'member@example.test', role: 'member' };
const booking: Booking = { pid: 'booking-1', booking_reference: 'CW-TEST', resource, start_datetime: eatDate() + 'T08:00', end_datetime: eatDate() + 'T09:00', total_amount: '150.00', currency: 'ETB', status: 'confirmed', notes: null, can_cancel: true, cancelled_at: null };
const response = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const slots = () => ({ slots: [{ start: eatDate() + 'T08:00', end: eatDate() + 'T08:30', available: true }, { start: eatDate() + 'T08:30', end: eatDate() + 'T09:00', available: false }] });
const quote = { minutes: 60, total_amount: '150.00', currency: 'ETB', hourly_rate: '150.00' };

describe('member journeys', () => {
  it('keeps the chosen desk through sign in, rotates CSRF, books, and cancels from history', async () => {
    let authenticated = false, cancelled = false;
    const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/bootstrap') return response({ csrf_token: authenticated ? 'signed-in-token' : 'guest-token', user: authenticated ? member : null, demo_catalog: true, recovery_enabled: false });
      if (path.startsWith('/api/spaces')) return response({ data: [space], current_page: 1, last_page: 1 });
      if (path === '/login') { expect((init?.headers as Record<string, string>)['X-CSRF-TOKEN']).toBe('guest-token'); authenticated = true; return response({}); }
      if (path.startsWith('/api/availability')) return response(slots());
      if (path === '/api/quote') return response(quote);
      if (path === '/api/bookings') {
        expect((init?.headers as Record<string, string>)['X-CSRF-TOKEN']).toBe('signed-in-token');
        expect(JSON.parse(String(init?.body)).request_key).toMatch(/^[\da-f-]{36}$/);
        return response(booking, 201);
      }
      if (path.startsWith('/api/bookings?')) return response({ data: [{ ...booking, status: cancelled ? 'cancelled' : 'confirmed', can_cancel: !cancelled }], current_page: 1, last_page: 1 });
      if (path.endsWith('/cancel')) { cancelled = true; return response({}); }
      throw new Error('Unexpected request ' + path);
    });
    vi.stubGlobal('fetch', fetcher); const user = userEvent.setup(); render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Find your workspace' }));
    await user.click(await screen.findByRole('button', { name: 'View times for Focus desk at The Workshop' }));
    await user.type(screen.getByLabelText('Email'), member.email); await user.type(screen.getByLabelText('Password'), 'test-password');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Sign in$/ }));
    await user.click(await screen.findByRole('button', { name: '08:00 available' }));
    const confirm = screen.getByRole('button', { name: 'Confirm reservation' }); await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm); expect(await screen.findByText('Your workday is booked.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'View my reservations' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel reservation' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel reservation' }));
    expect(await screen.findByText('cancelled')).toBeVisible(); expect(screen.queryByRole('button', { name: 'Cancel reservation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Manage studio' })).not.toBeInTheDocument();
  });

  it('ignores an obsolete quote and prevents confirming the changed duration until priced', async () => {
    const pending: ((value: Response) => void)[] = [];
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path.startsWith('/api/availability') ? response(slots()) : new Promise<Response>(resolve => pending.push(resolve))));
    const user = userEvent.setup(); render(<BookingDialog resource={resource} demo onClose={() => {}} onHistory={() => {}} />);
    await user.click(await screen.findByRole('button', { name: '08:00 available' })); await waitFor(() => expect(pending).toHaveLength(1));
    await user.selectOptions(screen.getByLabelText('Duration'), '90'); await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => { pending[0](response(quote)); });
    expect(screen.getByRole('button', { name: 'Confirm reservation' })).toBeDisabled();
    await act(async () => { pending[1](response({ ...quote, minutes: 90, total_amount: '225.00' })); });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm reservation' })).toBeEnabled());
    expect(screen.getByText('90 minutes', { selector: 'span' })).toBeVisible();
  });

  it('invalidates the selected time when the workday changes and ignores old availability', async () => {
    const pending: ((value: Response) => void)[] = [];
    vi.stubGlobal('fetch', vi.fn((path: string) => path.startsWith('/api/availability/calendar') ? Promise.resolve(response({ events: [] })) : path.startsWith('/api/availability/week') ? Promise.resolve(response({ days: [] })) : new Promise<Response>(resolve => pending.push(resolve))));
    render(<BookingDialog resource={resource} demo onClose={() => {}} onHistory={() => {}} />);
    const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'Africa/Addis_Ababa' });
    fireEvent.change(screen.getByLabelText('Your workday'), { target: { value: tomorrow } });
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => { pending[1](response({ slots: [] })); pending[0](response(slots())); });
    expect(await screen.findByText(/No opening hours remain on this date/)).toBeVisible(); expect(screen.queryByRole('button', { name: '08:00 available' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm reservation' })).toBeDisabled();
  });

  it('reuses an idempotency key when retrying the same reservation after a network failure', async () => {
    const keys: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path.startsWith('/api/availability')) return response(slots());
      if (path === '/api/quote') return response(quote);
      keys.push(JSON.parse(String(init?.body)).request_key);
      if (keys.length === 1) throw new Error('Connection interrupted');
      return response(booking, 201);
    }));
    const user = userEvent.setup(); render(<BookingDialog resource={resource} demo onClose={() => {}} onHistory={() => {}} />);
    await user.click(await screen.findByRole('button', { name: '08:00 available' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm reservation' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Confirm reservation' })); await screen.findByText('Connection interrupted');
    await user.click(screen.getByRole('button', { name: 'Confirm reservation' })); await screen.findByText('Your workday is booked.'); expect(keys[0]).toBe(keys[1]);
  });
});

describe('studio forms', () => {
  it('clears the add-item form after saving so the next facility starts empty', async () => {
    const fetcher = vi.fn(async (_path: string, init?: RequestInit) => response(init?.method === 'POST' ? {} : [{ pid: 'wifi', name: 'WiFi' }]));
    vi.stubGlobal('fetch', fetcher); const user = userEvent.setup();
    render(<TaxonomyDialog kind="amenities" initialItems={[]} onClose={() => {}} onChanged={() => {}} />);
    await user.type(screen.getByLabelText('Name'), 'WiFi'); await user.click(screen.getByRole('button', { name: 'Save item' }));
    await screen.findByText('WiFi'); expect(screen.getByLabelText('Name')).toHaveValue('');
  });
  it('submits split hours and the administrator assignment while clearing all amenities', async () => {
    const fetcher = vi.fn(async (_path: string, _init?: RequestInit) => response({})); vi.stubGlobal('fetch', fetcher); const saved = vi.fn();
    const user = userEvent.setup(); render(<SpaceForm space={space} admin managers={[{ pid: 'manager-1', name: 'Manager', role: 'space_manager' }]} amenities={[{ pid: 'wifi', name: 'WiFi' }]} onClose={() => {}} onSaved={saved} />);
    await user.click(screen.getByRole('button', { name: 'Save space' })); await waitFor(() => expect(saved).toHaveBeenCalled());
    const data = JSON.parse(String(fetcher.mock.calls[0][1]?.body)); expect(data.amenities).toEqual([]); expect(data.manager_pid).toBe('manager-1'); expect(data.opening_hours.monday).toHaveLength(2);
  });
  it('sends an empty equipment array when the final room facility is unchecked', async () => {
    const fetcher = vi.fn(async (_path: string, _init?: RequestInit) => response({})); vi.stubGlobal('fetch', fetcher); const user = userEvent.setup();
    render(<ResourceForm space={space} type="meeting_room" resource={{ ...resource, type: 'meeting_room', equipment: [{ pid: 'screen', name: 'Screen' }] }} equipment={[{ pid: 'screen', name: 'Screen' }]} onClose={() => {}} onSaved={() => {}} />);
    await user.click(screen.getByLabelText('Screen')); await user.click(screen.getByRole('button', { name: 'Save resource' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalled()); expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body)).equipment).toEqual([]);
  });
  it('requires a separate confirmation before deleting a shared facility', async () => {
    const fetcher = vi.fn(async (_path: string, init?: RequestInit) => response(init?.method === 'DELETE' ? {} : [])); vi.stubGlobal('fetch', fetcher);
    const user = userEvent.setup(); render(<TaxonomyDialog kind="amenities" initialItems={[{ pid: 'wifi', name: 'WiFi' }]} onClose={() => {}} onChanged={() => {}} />);
    await user.click(screen.getByRole('button', { name: /^Remove$/ })); expect(fetcher).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Remove item' })); await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/amenities/wifi', expect.objectContaining({ method: 'DELETE' })));
    await screen.findByText('Add an item');
  });
});
