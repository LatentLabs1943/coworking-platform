import { useRealtimeRefresh } from '../realtime';
import { useEffect, useMemo, useRef, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Availability, Booking, Quote, Resource } from '../types';
import { dateLabel, eatDate, interval, money } from '../utils';
import { AvailabilityCalendar } from './CalendarLoader';
import { CalendarLinks } from './CalendarLinks';
import { PassBooking } from './PassBooking';
import { Dialog, ErrorMessage, useTask } from './common';

export function BookingDialog({ resource, demo, initialStart = '', onClose, onHistory }: { resource: Resource; demo: boolean; initialStart?: string; onClose: () => void; onHistory: () => void }) {
  const [date, setDate] = useState(() => initialStart.slice(0, 10) || eatDate()), [start, setStart] = useState(initialStart), [duration, setDuration] = useState(60), [notes, setNotes] = useState('');
  const [availability, setAvailability] = useState<Availability | null>(null), [slotsLoading, setSlotsLoading] = useState(true), [slotsError, setSlotsError] = useState('');
  const [quote, setQuote] = useState<{ key: string; data: Quote } | null>(null), [quoteError, setQuoteError] = useState(''), [quoteLoading, setQuoteLoading] = useState(false);
  const [booked, setBooked] = useState<Booking | null>(null), task = useTask();
  const [basis, setBasis] = useState<'hourly' | 'day' | 'month'>('hourly'), [passBusy, setPassBusy] = useState(false);
  const [refreshRevision, setRefreshRevision] = useState(0);
  const refresh = () => { setQuote(null); setSlotsLoading(true); setRefreshRevision(value => value + 1); };
  const connectionStatus = useRealtimeRefresh(booked ? null : 'availability.' + resource.space_pid, refresh);
  const request = useRef({ payload: '', key: '' });
  const payload = useMemo(() => start && start.startsWith(date + 'T') ? interval(resource, start, duration) : null, [resource, date, start, duration]);
  const payloadKey = JSON.stringify(payload);
  useEffect(() => {
    const controller = new AbortController(); setSlotsLoading(true); setAvailability(null); setSlotsError('');
    void api<Availability>('/api/availability?' + new URLSearchParams({ type: resource.type, resource_pid: resource.pid, date }), 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setAvailability(data); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setSlotsError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setSlotsLoading(false); });
    return () => controller.abort();
  }, [date, resource, refreshRevision]);
  useEffect(() => {
    const controller = new AbortController(); setQuote(null); setQuoteError(''); setQuoteLoading(Boolean(payload));
    if (payload) void api<Quote>('/api/quote', 'POST', payload, controller.signal)
      .then(data => { if (!controller.signal.aborted) setQuote({ key: payloadKey, data }); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setQuoteError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setQuoteLoading(false); });
    return () => controller.abort();
  }, [payload, payloadKey, refreshRevision]);
  const ready = Boolean(payload && quote && quote.key === payloadKey && !quoteLoading && !slotsLoading);
  return <Dialog title={booked ? 'Your workday is booked.' : resource.name} kicker={booked ? 'YOU’RE ALL SET' : 'MAKE IT YOURS'} onClose={onClose} wide>
    {booked ? <><p className="dialog-description">{booked.resource.name} at {booked.resource.space_name}</p><div className="panel"><p className="mb-3"><strong>{dateLabel(booked.start_datetime)}</strong> · {booked.start_datetime.slice(11)}–{booked.end_datetime.slice(11)} EAT</p><p className="mb-3">{money(booked.total_amount)} ETB · {booked.status}</p><p className="helper">Reference: {booked.booking_reference}</p></div><CalendarLinks booking={booked} /><button className="button button-dark mt-5" onClick={onHistory}>View my reservations</button></> : <>
      <p className="dialog-description">{resource.space_name} · {resource.capacity === 1 ? 'Desk' : `${resource.capacity} people`} · {money(resource.hourly_rate)} ETB/hour<br />All dates and times are in Addis Ababa (EAT, UTC+3).</p>
      {!!resource.equipment.length && <div className="tags">{resource.equipment.map(e => <span className="tag" key={e.pid}>{e.name}</span>)}</div>}
      {resource.type === 'desk' && <label className="mb-5">Reservation type<select value={basis} disabled={task.busy || passBusy} onChange={event => setBasis(event.target.value as typeof basis)}><option value="hourly">Hourly</option>{resource.daily_rate != null && <option value="day">Day pass · {money(resource.daily_rate)} ETB</option>}{resource.monthly_rate != null && <option value="month">Month pass · {money(resource.monthly_rate)} ETB</option>}</select></label>}
      <div className="my-3 flex flex-wrap items-center justify-between gap-3"><p className="helper" role="status">{connectionStatus}</p><button type="button" className="button" disabled={task.busy || passBusy} onClick={refresh}>Refresh availability</button></div>
      {basis === 'hourly' ? <><AvailabilityCalendar revision={refreshRevision} onRefresh={refresh} resource={resource} date={date} selected={start} disabled={task.busy} onChoose={(day, time) => { setDate(day); setStart(time); task.setError(''); }} />
      <form id="booking-form" className="form-stack" onSubmit={event => {
        event.preventDefault(); if (!ready || !payload) return;
        void task.run(async () => {
          const data = { ...payload, notes };
          const snapshot = JSON.stringify(data);
          if (request.current.payload !== snapshot) request.current = { payload: snapshot, key: crypto.randomUUID() };
          const result = await api<Booking>('/api/bookings', 'POST', { ...data, request_key: request.current.key });
          setBooked(result);
        });
      }}>
        <label>Your workday<input type="date" name="date" value={date} min={eatDate()} required disabled={task.busy} onChange={e => { setDate(e.target.value); setStart(''); task.setError(''); }} /></label>
        <div><span className="helper" id="slot-help">Choose a start time. Crossed-out times are reserved.</span><div className="my-4 mb-6 grid grid-cols-4 gap-2 sm:grid-cols-5" aria-describedby="slot-help" aria-live="polite" aria-busy={slotsLoading}>
          {slotsLoading ? <span className="helper col-span-full">Loading availability…</span> : !availability?.slots.length ? <span className="helper col-span-full">No opening hours remain on this date. Try another day.</span> : availability.slots.map(slot => <button type="button" key={slot.start} className={`rounded-md border px-[5px] py-[11px] text-sm disabled:bg-lilac disabled:line-through ${start === slot.start ? 'border-ink bg-lime text-on-lime' : 'border-line bg-surface'}`} aria-label={`${slot.start.slice(11)} ${slot.available ? 'available' : slot.reason === 'maintenance' ? 'maintenance' : 'reserved'}`} aria-pressed={start === slot.start} disabled={!slot.available || task.busy} onClick={() => { setStart(slot.start); task.setError(''); }}>{slot.start.slice(11)}</button>)}
        </div><ErrorMessage message={slotsError} /></div>
        <div className="row"><label>Start time<select name="start" value={start} required disabled={slotsLoading || task.busy} onChange={e => { setStart(e.target.value); task.setError(''); }}><option value="">Choose a start</option>{availability?.slots.filter(s => s.available).map(s => <option value={s.start} key={s.start}>{s.start.slice(11)}</option>)}</select></label><label>Duration<select name="duration" value={duration} disabled={task.busy} onChange={e => { setDuration(Number(e.target.value)); task.setError(''); }}>{Array.from({ length: 16 }, (_, i) => <option value={(i + 1) * 30} key={i}>{(i + 1) * 30} minutes</option>)}</select></label></div>
        <label>Note for the studio (optional)<textarea name="notes" maxLength={1000} placeholder="Anything we should know?" value={notes} disabled={task.busy} onChange={e => setNotes(e.target.value)} /></label>
        <div className="mt-4 flex items-center justify-between gap-[15px] rounded-[9px] bg-lilac p-5" aria-live="polite">
          {ready && quote && payload ? <><span>{quote.data.minutes} minutes<br /><small>{payload.start_datetime.slice(11)}–{payload.end_datetime.slice(11)} EAT</small></span><strong className="text-[28px] font-medium tracking-[-.03em]">{money(quote.data.total_amount)} <small>ETB</small></strong></> : <span>{quoteLoading ? 'Checking your total…' : quoteError ? 'That duration is unavailable. Try a shorter stay or a different start time.' : 'Choose a start time to see your total.'}</span>}
        </div><ErrorMessage message={quoteError || task.error} />
        <p className="helper">{demo ? 'Demonstration only: no real workspace access or payments. Future reservations can be cancelled from your reservations.' : 'No online payment is collected. Pay the space directly. Future reservations can be cancelled from your reservations.'}</p>
        <button className="button button-dark" disabled={!ready || task.busy}>{task.busy ? 'Reserving…' : 'Confirm reservation'}</button>
      </form></> : <PassBooking refreshRevision={refreshRevision} initialDate={date} onDateChange={day => { setDate(day); setStart(''); }} onBusy={setPassBusy} key={basis} resource={resource} basis={basis} demo={demo} onHistory={onHistory} />}
    </>}
  </Dialog>;
}
