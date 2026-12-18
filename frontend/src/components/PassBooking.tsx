import { CalendarLinks } from './CalendarLinks';
import { useEffect, useRef, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Booking, PassQuote, Resource } from '../types';
import { dateLabel, eatDate, money } from '../utils';
import { ErrorMessage, useTask } from './common';

export function PassBooking({ resource, basis, demo, onHistory, onBusy, initialDate, onDateChange, refreshRevision = 0 }: { refreshRevision?: number; resource: Resource; basis: 'day' | 'month'; demo: boolean; onHistory: () => void; onBusy?: (busy: boolean) => void; initialDate?: string; onDateChange?: (date: string) => void }) {
  const [date, setDate] = useState(initialDate || eatDate), [notes, setNotes] = useState(''), [quote, setQuote] = useState<{ key: string; revision: number; value: PassQuote } | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(false), [booked, setBooked] = useState<Booking | null>(null);
  const task = useTask(), request = useRef({ payload: '', key: '' });
  useEffect(() => { onBusy?.(task.busy); }, [task.busy, onBusy]);
  const payload = { type: 'desk', resource_pid: resource.pid, rate_basis: basis, date }, key = JSON.stringify(payload);
  useEffect(() => {
    const controller = new AbortController(); setQuote(null); setLoading(true); setError('');
    void api<PassQuote>('/api/pass-quote', 'POST', JSON.parse(key), controller.signal)
      .then(value => { if (!controller.signal.aborted) setQuote({ key, revision: refreshRevision, value }); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [key, refreshRevision]);
  const ready = quote?.key === key && quote?.revision === refreshRevision && !loading;
  if (booked) return <div className="panel"><h3>Your desk pass is booked.</h3><p className="mb-3">{dateLabel(booked.start_datetime)} – {dateLabel(booked.end_datetime)}<br />{money(booked.total_amount)} ETB · {booked.rate_basis} pass</p><p className="helper mb-4">Reference: {booked.booking_reference}</p><CalendarLinks booking={booked} /><button className="button button-dark mt-4" onClick={onHistory}>View my reservations</button></div>;
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault(); if (!ready) return;
    void task.run(async () => {
      const data = { ...payload, notes }, snapshot = JSON.stringify(data);
      if (request.current.payload !== snapshot) request.current = { payload: snapshot, key: crypto.randomUUID() };
      setBooked(await api<Booking>('/api/bookings', 'POST', { ...data, request_key: request.current.key }));
    });
  }}>
    <p className="helper">{basis === 'day' ? 'Reserve this desk from its first opening to its last closing on one date, including breaks.' : 'Reserve this desk exclusively for one month from the chosen date; month-end renewals are clamped to the last calendar day.'} Access is limited to the space’s opening windows. Closed days and breaks do not provide access. Choose a date whose first opening is still in the future.</p>
    <label>Pass start date<input type="date" value={date} min={eatDate()} required disabled={task.busy} onChange={event => { setDate(event.target.value); onDateChange?.(event.target.value); task.setError(''); }} /></label>
    <label>Note for the studio (optional)<textarea value={notes} disabled={task.busy} maxLength={1000} onChange={event => setNotes(event.target.value)} /></label>
    {loading && <p role="status">Checking your pass…</p>}{ready && quote && <div className="rounded-lg bg-lilac p-5"><strong className="text-2xl">{money(quote.value.total_amount)} ETB</strong><p className="helper mt-2">{dateLabel(quote.value.start_datetime)} {quote.value.start_datetime.slice(11)} – {dateLabel(quote.value.end_datetime)} {quote.value.end_datetime.slice(11)} EAT</p>{quote.value.renewal_date && <p className="helper">Period ends before {quote.value.renewal_date}. No automatic renewal.</p>}</div>}
    <ErrorMessage message={error || task.error} /><p className="helper">{demo ? 'Portfolio demonstration only. No real workspace access or payment.' : 'No online charge. Arrange payment directly with the space.'}</p>
    <button className="button button-dark" disabled={!ready || task.busy}>{task.busy ? 'Reserving…' : `Confirm ${basis} pass`}</button>
  </form>;
}
