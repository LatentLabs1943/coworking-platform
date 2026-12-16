import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Booking } from '../types';
import { Dialog, ErrorMessage, useTask } from './common';
import { InvoicePanel } from './InvoicePanel';
import type { PaymentOrder } from './InvoicePanel';
interface Options { local_enabled: boolean; global_enabled: boolean; global_note: string; usd_amount?: number; order: PaymentOrder | null }
export function PaymentDialog({ booking, onClose, onPaid }: { booking: Booking; onClose: () => void; onPaid: () => void }) {
  const [options, setOptions] = useState<Options | null>(null), [order, setOrder] = useState<PaymentOrder | null>(null);
  const [method, setMethod] = useState<'local' | 'global'>('local'), [loadError, setLoadError] = useState('');
  const task = useTask();
  useEffect(() => {
    const controller = new AbortController();
    void api<Options>(`/api/bookings/${booking.pid}/payment`, 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) { setOptions(data); setOrder(data.order); if (data.order?.currency === 'USD') setMethod('global'); } })
      .catch(error => { if (!controller.signal.aborted && !aborted(error)) setLoadError(errorMessage(error)); });
    return () => controller.abort();
  }, [booking.pid]);
  return <Dialog title="Reservation payment" onClose={onClose}>
    <p className="dialog-description">{booking.resource.name} · {booking.booking_reference}. Payment is tracked separately from your reservation. Cancellation does not automatically refund a transfer.</p>
    <ErrorMessage message={loadError || task.error} />
    {!options && !loadError && <p role="status">Loading payment options…</p>}
    {options && <>
      <fieldset className="mb-5 flex flex-wrap gap-4"><legend className="mb-2 font-semibold">Choose a payment option</legend>
        <label className="flex flex-row! items-center gap-2"><input className="w-auto! shrink-0" disabled={Boolean(order && order.currency === 'USD')} type="radio" name="payment-region" checked={method === 'local'} onChange={() => setMethod('local')} />Local · Telebirr / ETB</label>
        <label className="flex flex-row! items-center gap-2"><input className="w-auto! shrink-0" disabled={Boolean(order && order.currency === 'ETB')} type="radio" name="payment-region" checked={method === 'global'} onChange={() => setMethod('global')} />Global · Polar / USD</label>
      </fieldset>
      {method === 'global' ? <><p role="status">{options.global_note} Your ETB reservation price has not been converted or charged.</p>
        {options.global_enabled && !order && <><p className="my-4 font-semibold">Separate USD demonstration price: ${options.usd_amount?.toFixed(2)} before sandbox tax.</p><button className="button button-dark" disabled={task.busy} onClick={() => void task.run(async () => setOrder(await api<PaymentOrder>(`/api/bookings/${booking.pid}/payment`, 'POST', {method:'global'})))}>Create USD sandbox checkout</button></>}
      </> : <>
        {!options.local_enabled && order?.status !== 'paid' && <p role="status">Local receipt verification is not configured. Do not send money.</p>}
        {!order && options.local_enabled && <button className="button button-dark" disabled={task.busy} onClick={() => void task.run(async () => setOrder(await api<PaymentOrder>(`/api/bookings/${booking.pid}/payment`, 'POST', {})))}>Show receiving details</button>}
      </>}
      {order && <><p className="helper my-3">This invoice’s payment method is fixed to prevent duplicate payments.</p><InvoicePanel key={order.pid} order={order} localEnabled={options.local_enabled} onUpdated={updated => { setOrder(updated); onPaid(); }} /></>}
    </>}
  </Dialog>;
}
