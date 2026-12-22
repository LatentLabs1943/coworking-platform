import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import type { CalendarRef, DatesSetInfo, EventClickInfo } from '@fullcalendar/react';
import dayGrid from '@fullcalendar/react/daygrid';
import timeGrid from '@fullcalendar/react/timegrid';
import interaction from '@fullcalendar/react/interaction';
import monarch from '@fullcalendar/react/themes/monarch';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/monarch/theme.css';
import '@fullcalendar/react/themes/monarch/palettes/purple.css';
import { api, aborted, errorMessage } from '../api';
import type { Resource } from '../types';
import { eatDate } from '../utils';
import { AvailabilityList } from './AvailabilityList';
import { ErrorMessage } from './common';

export type CalendarState = 'available' | 'reserved' | 'maintenance' | 'elapsed' | 'unavailable';
export interface CalendarInterval { start: string; end: string; state: CalendarState }
const labels: Record<CalendarState, string> = { available: 'Available', reserved: 'Booked', maintenance: 'Maintenance', elapsed: 'Past time', unavailable: 'Unavailable' };
const colors: Record<CalendarState, [string, string]> = {
  available: ['var(--calendar-available-bg)', 'var(--calendar-available-text)'],
  reserved: ['var(--calendar-reserved-bg)', 'var(--calendar-reserved-text)'],
  maintenance: ['var(--calendar-maintenance-bg)', 'var(--calendar-maintenance-text)'],
  elapsed: ['var(--calendar-muted-bg)', 'var(--calendar-muted-text)'],
  unavailable: ['var(--calendar-muted-bg)', 'var(--calendar-muted-text)'],
};
const shift = (date: string, days: number) => new Date(Date.parse(date + 'T12:00Z') + days * 86400000).toISOString().slice(0, 10);
const plusHalfHour = (time: string) => new Date(Date.parse(time + ':00Z') + 1800000).toISOString().slice(0, 16);
const formatPeriodDay = (day: string, full = false) => new Intl.DateTimeFormat('en-GB', full
  ? { dateStyle: 'full', timeZone: 'UTC' }
  : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));
export function calendarPeriodTitle(view: string, start: string, end: string, fallback: string) {
  if (view === 'timeGridDay') return formatPeriodDay(start, true);
  if (view === 'timeGridWeek') return `${formatPeriodDay(start)} – ${formatPeriodDay(shift(end, -1))}`;
  return fallback;
}
export function calendarEventLabel(start: string, end: string, state: CalendarState) {
  return `${labels[state]}, ${formatPeriodDay(start.slice(0, 10), true)}, ${start.slice(11, 16)}–${end.slice(11, 16)} EAT`;
}
const views = [['dayGridMonth', 'Month'], ['timeGridWeek', 'Week'], ['timeGridDay', 'Day']] as const;
export function calendarEvents(intervals: CalendarInterval[], month: boolean, selected: string) {
  return intervals.flatMap(interval => {
    const pieces: CalendarInterval[] = [];
    if (!month && interval.state === 'available') {
      for (let start = interval.start; start < interval.end; start = plusHalfHour(start)) pieces.push({ ...interval, start, end: plusHalfHour(start) < interval.end ? plusHalfHour(start) : interval.end });
    } else pieces.push(interval);
    return pieces.map(piece => ({
      id: piece.start + piece.state, start: piece.start, end: piece.end, title: labels[piece.state],
      color: piece.start === selected && piece.state === 'available' ? '#d9e674' : colors[piece.state][0],
      contrastColor: piece.start === selected && piece.state === 'available' ? '#33471b' : colors[piece.state][1], extendedProps: { state: piece.state },
    }));
  });
}
export function AvailabilityCalendar({ resource, date, selected, disabled, onChoose, revision = 0, onRefresh }: { revision?: number; onRefresh?: () => void; resource: Resource; date: string; selected: string; disabled: boolean; onChoose: (day: string, time: string) => void }) {
  const calendar = useRef<CalendarRef>(null);
  const previousDate = useRef(date);
  const [view, setView] = useState('timeGridWeek'), [title, setTitle] = useState('Your work calendar');
  const [listDate, setListDate] = useState(date);
  const [range, setRange] = useState({ start: '', end: '' }), [intervals, setIntervals] = useState<CalendarInterval[]>([]);
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [refresh, setRefresh] = useState(0), [notice, setNotice] = useState('');
  const today = eatDate();
  const validRange = useMemo(() => ({ start: today.slice(0, 7) + '-01', end: shift(today, 91) }), [today]);
  const datesSet = useCallback((info: DatesSetInfo) => {
    const start = info.startStr.slice(0, 10), end = info.endStr.slice(0, 10);
    setTitle(calendarPeriodTitle(info.view.type, start, end, info.view.title)); setView(info.view.type);
    setRange(old => old.start === start && old.end === end ? old : { start, end });
    const month = shift(start, 7).slice(0, 7);
    setListDate(current => {
      if (info.view.type === 'dayGridMonth') return current.slice(0, 7) === month ? current : month + '-01';
      return current >= start && current < end ? current : start < today ? today : start;
    });
  }, [today]);
  useEffect(() => {
    if (!range.start) return;
    const controller = new AbortController(); setBusy(true); setIntervals([]); setError(''); setNotice('');
    void api<{ events: CalendarInterval[] }>('/api/availability/calendar?' + new URLSearchParams({ type: resource.type, resource_pid: resource.pid, ...range }), 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setIntervals(data.events || []); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [resource.pid, resource.type, range, refresh, revision]);
  useEffect(() => {
    if (date && date !== previousDate.current) calendar.current?.getApi().gotoDate(date);
    if (date && date !== previousDate.current) setListDate(date);
    previousDate.current = date;
  }, [date]);
  function pick(info: EventClickInfo) {
    if (busy || disabled) return;
    const start = info.event.startStr.slice(0, 16), state = info.event.extendedProps.state as CalendarState;
    if (view === 'dayGridMonth') { setListDate(start.slice(0, 10)); calendar.current?.getApi().changeView('timeGridDay', start.slice(0, 10)); return; }
    if (state !== 'available') { setNotice(`${labels[state]} · ${start.slice(11)}–${info.event.endStr.slice(11, 16)} EAT. Choose a green time instead.`); return; }
    setNotice(`Selected ${start.slice(0, 10)} at ${start.slice(11)} EAT. Check your full duration below.`);
    onChoose(start.slice(0, 10), start);
  }
  return <section className="co-calendar my-5 min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_8px_30px_#24203306]" aria-label="Availability calendar" aria-busy={busy}>
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line p-4 sm:p-5">
      <div><p className="eyebrow mb-1 text-[10px] text-purple">MAKE ROOM IN YOUR DAY</p><h3 className="mb-0 text-xl" aria-live="polite" aria-atomic="true">{title}</h3><p className="helper mt-1 text-xs">{resource.name} · Addis Ababa / EAT</p></div>
      <div className="flex rounded-xl bg-lilac p-1" role="group" aria-label="Calendar view">{views.map(([id, label]) => <button key={id} type="button" className={'rounded-lg px-3 py-2 text-sm font-semibold ' + (view === id ? 'bg-surface text-ink shadow-sm' : 'text-muted')} aria-pressed={view === id} disabled={disabled} onClick={() => calendar.current?.getApi().changeView(id)}>{label}</button>)}</div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div className="flex items-center gap-2"><button type="button" className="icon-button" aria-label="Previous calendar period" disabled={disabled || range.start <= today} onClick={() => calendar.current?.getApi().prev()}>←</button><button type="button" className="text-button no-underline" disabled={disabled} onClick={() => calendar.current?.getApi().gotoDate(today)}>Today</button><button type="button" className="icon-button" aria-label="Next calendar period" disabled={disabled || range.end > shift(today, 90)} onClick={() => calendar.current?.getApi().next()}>→</button></div><button className="text-button" type="button" disabled={disabled || busy} onClick={() => onRefresh ? onRefresh() : setRefresh(n => n + 1)}>Refresh calendar</button></div>
    <div className="flex flex-wrap gap-x-4 gap-y-2 px-5 pb-4 text-xs">{(['available', 'reserved', 'maintenance'] as const).map(state => <span className="flex items-center gap-2" key={state}><span className="size-2.5 rounded-full" style={{ background: colors[state][1] }} />{labels[state]}</span>)}<span className="text-muted">Blank hours: closed · Grey: past/unavailable</span></div>
    <div className="px-3"><ErrorMessage message={error} /></div>
    <p className="sr-only" role="status">{busy ? 'Loading calendar availability…' : error ? 'Calendar availability could not be loaded. Refresh calendar to try again.' : notice || 'Calendar ready. Choose an available time; in Month view choose an interval to open that day.'}</p>
    <div className="calendar-surface relative overflow-x-auto px-2 pb-2 sm:px-4 sm:pb-4">
      {busy && <div className="absolute inset-x-4 top-2 z-10 rounded-lg border border-line bg-surface/95 p-3 text-center text-sm shadow-sm">Loading availability…</div>}
      <div style={{ minWidth: view === 'timeGridWeek' ? 760 : undefined }}><FullCalendar ref={calendar} plugins={[monarch, dayGrid, timeGrid, interaction]} initialView="timeGridWeek" initialDate={date}
        timeZone="Africa/Addis_Ababa" headerToolbar={false} height={600} firstDay={1} allDaySlot={false} slotMinTime="00:00:00" slotMaxTime="24:00:00"
        scrollTime="08:00:00" slotDuration="00:30:00" slotHeaderInterval="01:00:00" slotHeaderFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        dayHeaderFormat={{ weekday: 'short', day: 'numeric' }}
        validRange={validRange} datesSet={datesSet} nowIndicator={true} editable={false} dayMaxEvents={3}
        events={calendarEvents(intervals, view === 'dayGridMonth', selected)} eventClick={pick} eventInteractive={true}
        eventDidMount={info => info.el.setAttribute('aria-label', calendarEventLabel(info.event.startStr, info.event.endStr, info.event.extendedProps.state as CalendarState))}
        dateClick={info => { if (view === 'dayGridMonth' && !busy && !disabled) { setListDate(info.dateStr.slice(0, 10)); calendar.current?.getApi().changeView('timeGridDay', info.dateStr.slice(0, 10)); } }}
        eventContent={info => <span className="block overflow-hidden px-1 py-0.5 text-[11px] leading-tight"><strong className="block truncate">{info.event.title}</strong><span className="truncate">{info.event.startStr.slice(11, 16)}–{info.event.endStr.slice(11, 16)}</span></span>}
      /></div>
    </div>
    <AvailabilityList day={listDate} intervals={intervals} busy={busy} error={error} disabled={disabled} minDate={today} maxDate={shift(today, 90)}
      onDayChange={day => { setListDate(day); calendar.current?.getApi().gotoDate(day); }}
      onChoose={(day, start) => { setNotice(`Selected ${day} at ${start.slice(11)} EAT. Check your full duration below.`); onChoose(day, start); }} />
    <div className="border-t border-line bg-lilac/50 p-4 text-xs leading-relaxed text-muted">{notice || 'Choose a green interval to start a reservation. Month view opens the selected day. Scroll across the week on small screens.'}<br />Live availability snapshot · Your complete stay and price are checked again before confirmation.</div>
  </section>;
}
