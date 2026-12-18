import { FeedbackDialog, FeedbackPanel } from './Feedback';
import { useRealtimeRefresh } from '../realtime';
import { CalendarLinks } from './CalendarLinks';
import { PaymentDialog } from './PaymentDialog';
import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Booking, Page, User } from '../types';
import { dateLabel, money } from '../utils';
import { Dialog, ErrorMessage, Pagination, useTask } from './common';

export function Reservations({ user, spacePid, revision, onLogin, onCancel }: { user: User | null; spacePid?: string; revision: number; onLogin: () => void; onCancel: (booking: Booking) => void }) {
  const [page, setPage] = useState(1), [result, setResult] = useState<Page<Booking> | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [liveRevision, setLiveRevision] = useState(0);
  const [feedback, setFeedback] = useState<Booking | null>(null), [feedbackRevision, setFeedbackRevision] = useState(0);
  const [payment, setPayment] = useState<Booking | null>(null);
  const liveStatus = useRealtimeRefresh(user && !spacePid ? 'reservations.' + user.pid : null, () => setLiveRevision(value => value + 1));
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController(); setBusy(true); setError('');
    void api<Page<Booking>>('/api/bookings?' + new URLSearchParams({ page: String(page), ...(spacePid ? { space_pid: spacePid } : {}) }), 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [user, spacePid, page, revision, liveRevision, feedbackRevision]);
  if (!user) return <div className="empty"><h3>Your next workday is waiting.</h3><p>Sign in to see and manage your reservations.</p><button className="button button-dark" onClick={onLogin}>Sign in</button></div>;
  return <div aria-busy={busy}><div className="mb-4 flex flex-wrap items-center justify-between gap-3">{!spacePid && <p className="helper" role="status">{liveStatus}</p>}<button className="button" disabled={busy} onClick={() => setLiveRevision(value => value + 1)}>Refresh reservations</button></div><ErrorMessage message={error} />{busy && !result && <p role="status">Loading reservations…</p>}
    {result?.data.map(b => <article key={b.pid} className="mb-4 flex flex-wrap items-center gap-3 rounded-[10px] border border-line border-l-4 border-l-purple bg-surface p-[19px] sm:flex-nowrap sm:gap-[25px] sm:p-6">
      <div className="basis-full sm:flex-1 sm:basis-0"><h3 className="mb-2">{b.resource.name}</h3><p className="mb-1.5">{b.resource.space_name} · {dateLabel(b.start_datetime)}</p><p className="mb-1.5">{b.start_datetime.slice(11)}–{b.rate_basis && b.rate_basis !== 'hourly' ? dateLabel(b.end_datetime) + ' ' : ''}{b.end_datetime.slice(11)} EAT · {money(b.total_amount)} ETB</p><span className="helper">{b.booking_reference}</span>{b.notes && <p className="helper">{b.notes}</p>}<CalendarLinks booking={b} /></div><span className="status">{b.status}{b.rate_basis && b.rate_basis !== 'hourly' ? ` · ${b.rate_basis} pass` : ''}</span>{b.can_cancel && <button className="button ml-auto" disabled={busy} onClick={() => onCancel(b)}>Cancel reservation</button>}
      {b.payment_status && b.payment_status !== 'unpaid' && <span className="helper capitalize">{b.payment_status === 'paid' ? 'Payment verified' : b.payment_status.replaceAll('_',' ')}{b.payment_status === 'paid' && b.status === 'cancelled' ? ' · refund review needed' : ''}</span>}
      {!spacePid && !b.feedback_pid && b.status === 'confirmed' && Date.parse(b.end_datetime + ':00+03:00') <= Date.now() && <button className="button" onClick={() => setFeedback(b)}>Share feedback</button>}
      {!spacePid && ((b.status === 'confirmed' && b.can_cancel) || Boolean(b.payment_status && b.payment_status !== 'unpaid')) && <button className="button" onClick={() => setPayment(b)}>{b.payment_status && b.payment_status !== 'unpaid' ? 'Payment receipt' : 'Payment options'}</button>}
    </article>)}
    {!busy && !error && result && !result.data.length && <div className="empty"><h3>No reservations yet.</h3><p>{spacePid ? 'Reservations for this space will appear here.' : 'Find a space and make room for your next good workday.'}</p></div>}
    {payment && <PaymentDialog booking={payment} onClose={() => setPayment(null)} onPaid={() => setLiveRevision(value => value + 1)} />}
    {feedback && <FeedbackDialog booking={feedback} onClose={() => setFeedback(null)} onSaved={() => { setFeedback(null); setFeedbackRevision(n => n + 1); }} />}
    {result && <Pagination page={result.current_page} last={result.last_page} onPage={setPage} busy={busy} />}
    {!spacePid && <FeedbackPanel revision={feedbackRevision} />}
  </div>;
}
export function CancelDialog({ booking, onClose, onSaved }: { booking: Booking; onClose: () => void; onSaved: () => void }) {
  const task = useTask();
  return <Dialog title="Cancel this reservation?" onClose={onClose}><p className="dialog-description">Your reserved time will be available to other members. The reservation remains in your history.</p><div className="form-actions"><button className="button" disabled={task.busy} onClick={onClose}>Keep reservation</button><button className="button button-dark" disabled={task.busy} onClick={() => void task.run(async () => { await api(`/api/bookings/${booking.pid}/cancel`, 'POST', {}); onSaved(); })}>{task.busy ? 'Cancelling…' : 'Yes, cancel reservation'}</button></div><ErrorMessage message={task.error} /></Dialog>;
}
