import { useEffect, useState } from 'react';
import { api, aborted, errorMessage } from '../api';
import type { Availability, Resource } from '../types';
import { eatDate, dateLabel } from '../utils';
import { ErrorMessage } from './common';

const shift = (date: string, days: number) => new Date(Date.parse(date + 'T12:00:00Z') + days * 86400000).toISOString().slice(0, 10);
export function AvailabilityCalendar({ resource, date, selected, disabled, onChoose, revision = 0, onRefresh }: { revision?: number; onRefresh?: () => void; resource: Resource; date: string; selected: string; disabled: boolean; onChoose: (day: string, time: string) => void }) {
  const [first, setFirst] = useState(date), [days, setDays] = useState<Availability[]>([]), [busy, setBusy] = useState(true), [error, setError] = useState(''), [refresh, setRefresh] = useState(0);
  useEffect(() => { if (date < first || date > shift(first, 6)) setFirst(date); }, [date, first]);
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setDays([]); setError('');
    void api<{ days: Availability[] }>('/api/availability/week?' + new URLSearchParams({ type: resource.type, resource_pid: resource.pid, date: first }), 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setDays(data.days || []); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [resource, first, refresh, revision]);
  const times = [...new Set(days.flatMap(day => day.slots.map(slot => slot.start.slice(11))))].sort();
  function page(amount: number) { const next = shift(first, amount); const day = next < eatDate() ? eatDate() : next; onChoose(day, ''); setFirst(day); }
  return <section className="my-5 rounded-xl border border-line bg-white" aria-label="Availability calendar" aria-busy={busy}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4"><div><h3 className="mb-1 text-base">Plan your workweek</h3><p className="helper">From {dateLabel(first + 'T12:00')} · EAT</p></div><div className="flex gap-2"><button className="button px-3" type="button" disabled={busy || disabled || first <= eatDate()} onClick={() => page(-7)} aria-label="Previous calendar week">←</button><button className="button px-3" type="button" disabled={busy || disabled || shift(first, 7) > shift(eatDate(), 90)} onClick={() => page(7)} aria-label="Next calendar week">→</button><button className="button px-3" type="button" disabled={busy || disabled} onClick={() => onRefresh ? onRefresh() : setRefresh(value => value + 1)}>Refresh</button></div></div>
    <ErrorMessage message={error} />{busy ? <p className="p-4 helper" role="status">Loading the calendar…</p> : <div className="max-h-[360px] overflow-auto rounded-b-xl" tabIndex={0} aria-label="Scrollable weekly time slots"><table className="w-full min-w-[650px] border-collapse text-center text-xs"><caption className="sr-only">Available half-hour start times. Choose a time, then check the total for your full stay.</caption><thead className="sticky top-0 z-1 bg-lilac"><tr><th className="sticky left-0 z-2 bg-lilac p-3" scope="col">EAT</th>{days.map(day => <th key={day.date} scope="col" className={'p-3 ' + (date === day.date ? 'bg-lime' : '')}>{new Date(day.date + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}</th>)}</tr></thead><tbody>{times.map(time => <tr key={time}><th scope="row" className="sticky left-0 z-1 border-t border-line bg-white p-2 font-normal text-muted">{time}</th>{days.map(day => { const slot = day.slots.find(value => value.start.slice(11) === time); return <td className="border-t border-line p-1" key={day.date}>{slot ? <button type="button" disabled={disabled || !slot.available} onClick={() => onChoose(day.date, slot.start)} aria-pressed={selected === slot.start} aria-label={`${day.date} ${time} ${slot.available ? 'available' : slot.reason || 'reserved'}`} className={'w-full rounded px-2 py-2 disabled:bg-lilac disabled:text-muted ' + (selected === slot.start ? 'bg-purple text-white' : 'bg-[#eef3df] text-ink')}>{slot.available ? 'Available' : slot.reason === 'maintenance' ? 'Maintenance' : 'Reserved'}</button> : <span className="text-muted">Closed</span>}</td>; })}</tr>)}</tbody></table>{!times.length && <p className="helper p-4">No opening hours remain in this week. Try another date.</p>}</div>}
    <p className="helper border-t border-line p-3">Availability snapshot · Green times are possible starts. Your full duration is checked before confirmation. Scroll across for every day.</p>
  </section>;
}
