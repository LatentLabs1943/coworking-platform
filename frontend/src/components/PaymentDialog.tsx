import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Booking } from '../types';
import { Dialog, ErrorMessage, useTask } from './common';

interface PaymentOrder {
  pid: string; status: 'unpaid' | 'paid'; amount: string; currency: 'ETB';
  receiver_number: string; receiver_name: string; demo: boolean; paid_at: string | null;
}
interface Options { local_enabled: boolean; global_enabled: boolean; global_note: string; order: PaymentOrder | null }
export function PaymentDialog({ booking, onClose, onPaid }: { booking: Booking; onClose: () => void; onPaid: () => void }) {
  const [options, setOptions] = useState<Options | null>(null), [order, setOrder] = useState<PaymentOrder | null>(null);
  const [method, setMethod] = useState<'local' | 'global'>('local'), [reference, setReference] = useState(''), [consent, setConsent] = useState(false), [notice, setNotice] = useState(''), [loadError, setLoadError] = useState('');
  const task = useTask();
  useEffect(() => {
    const controller = new AbortController();
    void api<Options>(`/api/bookings/${booking.pid}/payment`, 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) { setOptions(data); setOrder(data.order); } })
      .catch(error => { if (!controller.signal.aborted && !aborted(error)) setLoadError(errorMessage(error)); });
    return () => controller.abort();
  }, [booking.pid]);
  return <Dialog title="Reservation payment" onClose={onClose}>
    <p className="dialog-description">{booking.resource.name} · {booking.booking_reference}. Payment is tracked separately from your reservation. Cancellation does not automatically refund a transfer.</p>
    <ErrorMessage message={loadError || task.error} />
    {!options && !loadError && <p role="status">Loading payment options…</p>}
    {options && <>
      <fieldset className="mb-5 flex flex-wrap gap-4"><legend className="mb-2 font-semibold">Choose a payment option</legend>
        <label className="flex flex-row! items-center gap-2"><input className="w-auto! shrink-0" type="radio" name="payment-region" checked={method === 'local'} onChange={() => setMethod('local')} />Local · Telebirr / ETB</label>
        <label className="flex flex-row! items-center gap-2"><input className="w-auto! shrink-0" type="radio" name="payment-region" checked={method === 'global'} onChange={() => setMethod('global')} />Global · Polar / USD</label>
      </fieldset>
      {method === 'global' ? <p role="status">{options.global_note} Your ETB reservation price has not been converted or charged.</p> : <>
        {!options.local_enabled && order?.status !== 'paid' && <p role="status">Local receipt verification is not configured. Do not send money.</p>}
        {!order && options.local_enabled && <button className="button button-dark" disabled={task.busy} onClick={() => void task.run(async () => setOrder(await api<PaymentOrder>(`/api/bookings/${booking.pid}/payment`, 'POST', {})))}>Show receiving details</button>}
        {order && <div className="rounded-xl border border-line bg-[#faf9ff] p-4">
          {order.demo && <p className="mb-3 font-semibold">Portfolio demonstration — do not transfer real money.</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2"><dt>Amount</dt><dd className="font-semibold">{order.amount} {order.currency}</dd><dt>Receiving number</dt><dd className="break-all font-mono">{order.receiver_number}</dd><dt>Account name</dt><dd className="break-words">{order.receiver_name}</dd><dt>Payment status</dt><dd className="font-semibold">{order.status === 'paid' ? 'Paid · receipt verified' : 'Unpaid'}</dd></dl>
          {order.status === 'paid' ? <p className="mt-4" role="status">This reservation’s payment is recorded. Contact the studio for any cancellation or refund review.</p> : options.local_enabled && <form className="mt-5 grid gap-4" onSubmit={event => { event.preventDefault(); void task.run(async () => {
            setNotice('');
            const result = await api<PaymentOrder | { status: 'pending'; message: string }>(`/api/payments/${order.pid}/telebirr`, 'POST', { reference: reference.trim(), consent });
            if ('message' in result) { setNotice(result.message); return; }
            setOrder(result); onPaid();
          }); }}>
            <label className="grid gap-2">Telebirr transaction number<input className="input" autoComplete="off" required pattern="[A-Za-z0-9]{8,14}" minLength={8} maxLength={14} value={reference} onChange={event => setReference(event.target.value)} /></label>
            <p className="helper">Use the complete transaction number from Telebirr’s SMS or history. Screenshots are not accepted. The exact amount must reach the displayed receiver; sender fees are separate. Use a fresh payment for this order and never share its reference.</p>
            <p className="helper">Links.et fetches and caches the receipt, including any payer details Telebirr publishes. It may retain cached receipts after account deletion. <a className="underline" href="https://links.et/privacy" target="_blank" rel="noopener noreferrer">Read Links.et’s privacy policy</a>.</p>
            <label className="flex flex-row! items-start gap-2"><input className="mt-1 w-auto! shrink-0" type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} /><span>I authorize sending this transaction number and the expected receiver/amount to Links.et to look up the receipt. I am authorized to use this payment.</span></label>
            <button className="button button-dark" disabled={task.busy || !consent}>{task.busy ? 'Checking receipt…' : 'Verify transaction'}</button>
          </form>}
          {notice && <p className="mt-3" role="status">{notice}</p>}
        </div>}
      </>}
    </>}
  </Dialog>;
}
