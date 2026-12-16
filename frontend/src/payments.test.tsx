import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { PaymentDialog } from './components/PaymentDialog';
import type { Booking } from './types';
const booking = { pid: 'booking-1', booking_reference: 'CW-TEST', resource: { name: 'Window desk' } } as Booking;
const order = { pid: 'order-1', status: 'unpaid', amount: '120.00', currency: 'ETB', receiver_number: '0911000000', receiver_name: 'Synthetic Receiver', demo: true, paid_at: null };
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

it('shows unavailable local and global methods honestly without creating an order', async () => {
  const fetcher = vi.fn(async () => response({ local_enabled: false, global_enabled: false, global_note: 'USD Polar sandbox checkout is not available yet.', order: null }));
  vi.stubGlobal('fetch', fetcher); render(<PaymentDialog booking={booking} onClose={vi.fn()} onPaid={vi.fn()} />);
  expect(await screen.findByText(/Local receipt verification is not configured/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Show receiving details' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('radio', { name: /Global/ }));
  expect(screen.getByText(/USD Polar sandbox checkout is not available yet/)).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('opens server-owned receiving details asks consent and only shows paid after verification', async () => {
  let attempts = 0;
  const paid = vi.fn();
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'GET') return response({ local_enabled: true, global_enabled: false, global_note: 'Setup pending', order: null });
    if (path.endsWith('/payment')) return response(order);
    const body = JSON.parse(String(init?.body)); expect(body).toEqual({ reference: 'FAKE1234AB', consent: true });
    return ++attempts === 1 ? response({ status: 'pending', message: 'The receipt is still being checked.' }, 202) : response({ ...order, status: 'paid', paid_at: '2026-12-16T07:00:00Z' });
  });
  vi.stubGlobal('fetch', fetcher); const user = userEvent.setup(); render(<PaymentDialog booking={booking} onClose={vi.fn()} onPaid={paid} />);
  await user.click(await screen.findByRole('button', { name: 'Show receiving details' }));
  expect(await screen.findByText('0911000000')).toBeVisible(); expect(screen.getByText('Synthetic Receiver')).toBeVisible();
  expect(screen.getByText(/do not transfer real money/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Verify transaction' })).toBeDisabled();
  await user.type(screen.getByLabelText('Telebirr transaction number'), 'FAKE1234AB');
  await user.click(screen.getByRole('checkbox'));
  await user.click(screen.getByRole('button', { name: 'Verify transaction' }));
  expect(await screen.findByText('The receipt is still being checked.')).toBeVisible(); expect(paid).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Verify transaction' }));
  expect(await screen.findByText('Paid · receipt verified')).toBeVisible(); expect(paid).toHaveBeenCalledOnce();
});

it('preserves unpaid state on a rejected receipt and prevents duplicate in-flight requests', async () => {
  let resolve: (value: Response) => void = () => {};
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'GET'
    ? response({ local_enabled: true, global_enabled: false, global_note: '', order })
    : new Promise<Response>(r => { resolve = r; }));
  vi.stubGlobal('fetch', fetcher); render(<PaymentDialog booking={booking} onClose={vi.fn()} onPaid={vi.fn()} />);
  await screen.findByText('Unpaid'); fireEvent.change(screen.getByLabelText('Telebirr transaction number'), { target: { value: 'FAKE1234AB' } });
  fireEvent.click(screen.getByRole('checkbox'));
  const form = screen.getByRole('button', { name: 'Verify transaction' }).closest('form')!;
  fireEvent.submit(form); fireEvent.submit(form);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  resolve(response({ message: 'Wrong receiver.' }, 422));
  expect(await screen.findByText('Wrong receiver.')).toBeVisible(); expect(screen.getByText('Unpaid')).toBeVisible();
});
