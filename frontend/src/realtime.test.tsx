import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { RealtimeProvider, createRealtimeClient, useRealtimeRefresh } from './realtime';
import { BookingDialog } from './components/BookingDialog';
import { PassBooking } from './components/PassBooking';
import type { Resource } from './types';
import { eatDate } from './utils';

const fake = vi.hoisted(() => ({ channels: new Map<string, Record<string, (...args: any[]) => void>>(), leaves: [] as string[], disconnect: vi.fn(), status: undefined as undefined | ((value: { current: string }) => void), options: undefined as any, instances: 0 }));
vi.mock('pusher-js', () => ({ default: class {
  connection = { bind: (_event: string, callback: typeof fake.status) => { fake.status = callback; }, unbind: vi.fn() };
  constructor(_key: string, options: unknown) { fake.options = options; fake.instances++; }
} }));
vi.mock('laravel-echo', () => ({ default: class {
  private(name: string) {
    const callbacks: Record<string, (...args: any[]) => void> = {}; fake.channels.set(name, callbacks);
    const channel = { listen: (_event: string, cb: () => void) => { callbacks.event = cb; return channel; }, subscribed: (cb: () => void) => { callbacks.subscribed = cb; return channel; }, error: (cb: () => void) => { callbacks.error = cb; return channel; } }; return channel;
  }
  leave(name: string) { fake.leaves.push(name); }
  disconnect() { fake.disconnect(); }
} }));
beforeEach(() => { fake.channels.clear(); fake.leaves.length = 0; fake.instances = 0; fake.disconnect.mockClear(); fake.status = undefined; });
const config = { key: 'public-app-key', host: 'coworking.example.test', port: 443, scheme: 'https' as const };

it('shares a private subscription and keeps it until the last listener leaves', () => {
  const client = createRealtimeClient(config), first = { changed: vi.fn(), status: vi.fn() }, second = { changed: vi.fn(), status: vi.fn() };
  const stopFirst = client.subscribe('availability.space', first), stopSecond = client.subscribe('availability.space', second);
  fake.channels.get('availability.space')!.subscribed(); fake.channels.get('availability.space')!.event();
  expect(first.changed).toHaveBeenCalledTimes(2); expect(second.changed).toHaveBeenCalledTimes(2);
  stopFirst(); expect(fake.leaves).toEqual([]); stopSecond(); expect(fake.leaves).toEqual(['availability.space']); client.disconnect(); expect(fake.disconnect).toHaveBeenCalledTimes(1);
});

it('marks disconnection and authorization failure paused and refreshes after resubscription', () => {
  const client = createRealtimeClient(config), listener = { changed: vi.fn(), status: vi.fn() };
  client.subscribe('studio.space', listener); const channel = fake.channels.get('studio.space')!;
  channel.subscribed(); fake.status!({ current: 'unavailable' }); expect(listener.status).toHaveBeenLastCalledWith(false);
  channel.subscribed(); expect(listener.changed).toHaveBeenCalledTimes(2); channel.error(); expect(listener.status).toHaveBeenLastCalledWith(false); client.disconnect();
});

function Consumer({ changed }: { changed: () => void }) { return <p>{useRealtimeRefresh('availability.space', changed)}</p>; }
it('creates no socket for guests or missing configuration and disconnects on sign out', async () => {
  const changed = vi.fn();
  const { rerender } = render(<RealtimeProvider userPid={null} config={config}><Consumer changed={changed} /></RealtimeProvider>);
  expect(fake.instances).toBe(0);
  rerender(<RealtimeProvider userPid="member" config={null}><Consumer changed={changed} /></RealtimeProvider>); expect(fake.instances).toBe(0);
  rerender(<RealtimeProvider userPid="member" config={config}><Consumer changed={changed} /></RealtimeProvider>);
  await waitFor(() => expect(fake.channels.has('availability.space')).toBe(true));
  act(() => fake.channels.get('availability.space')!.subscribed());
  expect(screen.getByText('Live updates connected')).toBeVisible();
  rerender(<RealtimeProvider userPid={null} config={config}><Consumer changed={changed} /></RealtimeProvider>);
  expect(fake.disconnect).toHaveBeenCalledTimes(1);
  await new Promise(resolve => setTimeout(resolve, 200)); expect(changed).not.toHaveBeenCalled();
});

it('coalesces event bursts and refreshes on focus even without a provider', async () => {
  const changed = vi.fn(); render(<Consumer changed={changed} />);
  act(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('focus')); });
  await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
});

it('authorizes through the same-origin CSRF API and keeps credentials out of browser options', async () => {
  const fetcher = vi.fn(async (_path: string, _init?: RequestInit) => new Response(JSON.stringify({ auth: 'public-app-key:signature' }), { headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetcher); const client = createRealtimeClient(config), callback = vi.fn();
  fake.options.channelAuthorization.customHandler({ socketId: '1.2', channelName: 'private-availability.space' }, callback);
  await waitFor(() => expect(callback).toHaveBeenCalledWith(null, { auth: 'public-app-key:signature' }));
  expect(fetcher.mock.calls[0][0]).toBe('/api/realtime/auth'); expect(fetcher.mock.calls[0][1]?.credentials).toBe('same-origin');
  expect(fake.options.forceTLS).toBe(true); expect(fake.options.wsHost).toBe('coworking.example.test'); expect(fake.options.wssPort).toBe(443); expect(JSON.stringify(fake.options)).not.toContain('secret'); client.disconnect();
});

const desk: Resource = { pid: 'live-desk', name: 'Live desk', type: 'desk', desk_type: 'hot_desk', space_pid: 'live-space', space_name: 'Live studio', hourly_rate: '120.00', status: 'available', capacity: 1, equipment: [] };
it('an incoming reservation signal invalidates a displayed quote and reloads occupied slots', async () => {
  let occupied = false; const day = eatDate();
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    const slots = [{ start: day + 'T09:00', end: day + 'T09:30', available: !occupied, reason: occupied ? 'reserved' : null }];
    const body = path.startsWith('/api/availability/week') ? { days: [{ date: day, slots }] } : path.startsWith('/api/availability') ? { slots }
      : occupied ? { message: 'This time is already reserved.' } : { minutes: 60, total_amount: '120.00' };
    return new Response(JSON.stringify(body), { status: path === '/api/quote' && occupied ? 409 : 200, headers: { 'Content-Type': 'application/json' } });
  }));
  const user = userEvent.setup(); render(<RealtimeProvider userPid="member" config={config}><BookingDialog resource={desk} demo onClose={() => {}} onHistory={() => {}} /></RealtimeProvider>);
  await user.click(await screen.findByRole('button', { name: '09:00 available' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm reservation' })).toBeEnabled());
  occupied = true; act(() => fake.channels.get('availability.live-space')!.event());
  await waitFor(() => expect(screen.getByRole('button', { name: '09:00 reserved' })).toBeDisabled());
  expect(screen.getByRole('button', { name: 'Confirm reservation' })).toBeDisabled();
});

it('a refreshed pass cannot use the previous revision quote while its replacement is pending', async () => {
  let count = 0;
  vi.stubGlobal('fetch', vi.fn(() => ++count === 1 ? Promise.resolve(new Response(JSON.stringify({ total_amount: '720.00', start_datetime: eatDate() + 'T08:00', end_datetime: eatDate() + 'T18:00' }), { headers: { 'Content-Type': 'application/json' } })) : new Promise<Response>(() => {})));
  const { rerender } = render(<PassBooking resource={desk} basis="day" demo refreshRevision={0} onHistory={() => {}} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm day pass' })).toBeEnabled());
  rerender(<PassBooking resource={desk} basis="day" demo refreshRevision={1} onHistory={() => {}} />);
  expect(screen.getByRole('button', { name: 'Confirm day pass' })).toBeDisabled();
});
