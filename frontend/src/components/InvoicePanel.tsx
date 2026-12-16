import { useState } from 'react';
import { api } from '../api';
import { ErrorMessage, useTask } from './common';
export interface PaymentOrder {
  pid: string; status: 'unpaid' | 'paid' | 'review' | 'refunded' | 'refund_review'; amount: string; currency: 'ETB' | 'USD';
  receiver_number: string | null; receiver_name: string | null; demo: boolean; paid_at: string | null;
  provider?: 'telebirr' | 'polar'; purpose?: 'reservation' | 'software_subscription'; checkout_url?: string | null;
  checkout_state?: string | null; checkout_expires_at?: string | null; access_until?: string | null;
}
export function InvoicePanel({ order, localEnabled, onUpdated }: { order: PaymentOrder; localEnabled: boolean; onUpdated: (order: PaymentOrder) => void }) {
  const [reference, setReference] = useState(''), [consent, setConsent] = useState(false), [notice, setNotice] = useState('');
  const task = useTask(), global = order.provider === 'polar' || order.currency === 'USD';
  const state = order.status === 'paid' ? (global ? 'Paid · sandbox invoice verified' : 'Paid · receipt verified') : order.status === 'unpaid' ? 'Unpaid' : order.status.replaceAll('_',' ');
  const url = order.checkout_url;
  const canCheckout = global && order.status === 'unpaid' && order.checkout_state === 'open' && url?.startsWith('https://sandbox.polar.sh/checkout/') && order.checkout_expires_at && new Date(order.checkout_expires_at).getTime() > Date.now();
  return <div className="rounded-xl border border-line bg-[#faf9ff] p-4">
    {(order.demo || global) && <p className="mb-3 font-semibold">Portfolio demonstration — do not transfer real money.{global && ' Polar sandbox accepts test card details only.'}</p>}
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2"><dt>Amount</dt><dd className="font-semibold">{order.amount} {order.currency}</dd>
      {!global && <><dt>Receiving number</dt><dd className="break-all font-mono">{order.receiver_number}</dd><dt>Account name</dt><dd className="break-words">{order.receiver_name}</dd></>}
      <dt>Payment status</dt><dd className="font-semibold capitalize">{state}</dd>
      {order.access_until && <><dt>Access until</dt><dd>{new Date(order.access_until).toLocaleString('en-GB',{timeZone:'Africa/Addis_Ababa'})} EAT</dd></>}
    </dl>
    <ErrorMessage message={task.error} />
    {order.status === 'paid' ? <p className="mt-4" role="status">This invoice’s payment is recorded. Contact the studio for any cancellation or refund review.</p> : order.status !== 'unpaid' ? <p className="mt-4" role="status">This payment needs studio review. Do not make another payment for this invoice.</p> : global ? <div className="mt-4">
      {canCheckout ? <a className="button button-dark" href={url!}>Continue to Polar sandbox</a> : <p role="status">This checkout is unavailable or needs reconciliation. Contact the studio before retrying.</p>}
      <p className="helper mt-3">Returning from checkout does not confirm payment. Refresh this page after Polar confirms it. Sandbox tax may appear at checkout.</p>
    </div> : localEnabled && <form className="mt-5 grid gap-4" onSubmit={event => { event.preventDefault(); void task.run(async () => {
      setNotice('');
      const result = await api<PaymentOrder | { status: 'pending'; message: string }>(`/api/payments/${order.pid}/telebirr`, 'POST', { reference: reference.trim(), consent });
      if ('message' in result) { setNotice(result.message); return; }
      onUpdated(result);
    }); }}>
      <label className="grid gap-2">Telebirr transaction number<input autoComplete="off" required pattern="[A-Za-z0-9]{8,14}" minLength={8} maxLength={14} value={reference} onChange={event => setReference(event.target.value)} /></label>
      <p className="helper">Use the complete transaction number from Telebirr’s SMS or history. Screenshots are not accepted. The exact amount must reach the displayed receiver; sender fees are separate. Use a fresh payment for this order and never share its reference.</p>
      <p className="helper">Links.et fetches and caches the receipt, including any payer details Telebirr publishes. It may retain cached receipts after account deletion. <a className="underline" href="https://links.et/privacy" target="_blank" rel="noopener noreferrer">Read Links.et’s privacy policy</a>.</p>
      <label className="flex flex-row! items-start gap-2"><input className="mt-1 w-auto! shrink-0" type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} /><span>I authorize sending this transaction number and the expected receiver/amount to Links.et to look up the receipt. I am authorized to use this payment.</span></label>
      <button className="button button-dark" disabled={task.busy || !consent}>{task.busy ? 'Checking receipt…' : 'Verify transaction'}</button>
    </form>}
    {notice && <p className="mt-3" role="status">{notice}</p>}
  </div>;
}
