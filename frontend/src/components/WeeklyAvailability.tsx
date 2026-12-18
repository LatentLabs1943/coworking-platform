import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Availability, Resource } from '../types';
import { dateLabel, eatDate } from '../utils';
import { ErrorMessage } from './common';

const shift = (date: string, days: number) => new Date(new Date(date + 'T12:00:00Z').getTime() + days * 86400000).toISOString().slice(0, 10);
export function WeeklyAvailability({ resource, date, onChoose }: { resource: Resource; date: string; onChoose: (date: string, start: string) => void }) {
  const [first, setFirst] = useState(date), [days, setDays] = useState<Availability[]>([]), [busy, setBusy] = useState(true), [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError('');
    void api<{ days: Availability[] }>('/api/availability/week?' + new URLSearchParams({ type: resource.type, resource_pid: resource.pid, date: first }), 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setDays(data.days); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [resource, first]);
  return <section className="panel my-5 bg-lilac" aria-label="Weekly availability" aria-busy={busy}>
    <div className="mb-3 flex items-center justify-between gap-2"><button type="button" className="button px-3" disabled={busy || first <= eatDate()} onClick={() => setFirst(shift(first, -7) < eatDate() ? eatDate() : shift(first, -7))}>Previous week</button><button type="button" className="button px-3" disabled={busy || days.length < 7 || shift(first, 7) > shift(eatDate(), 90)} onClick={() => setFirst(shift(first, 7))}>Next week</button></div>
    <p className="helper mb-3">Seven days from {dateLabel(first + 'T12:00')}. Counts show half-hour slots, not complete-stay availability. Choose a day, then check your duration.</p>
    {busy && <p role="status" className="helper">Loading the week…</p>}<ErrorMessage message={error} />
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{days.map(day => {
      const open = day.slots.filter(slot => slot.available), maintenance = day.slots.filter(slot => slot.reason === 'maintenance').length;
      return <button type="button" key={day.date} disabled={busy || !open.length} aria-label={'Choose ' + day.date} className={'rounded-lg border p-3 text-left ' + (date === day.date ? 'border-purple bg-surface ring-1 ring-purple' : 'border-line bg-surface')} onClick={() => onChoose(day.date, open[0].start)}><strong className="block text-sm">{dateLabel(day.date + 'T12:00')}</strong><span className="helper mt-1 block text-xs">{open.length ? `${open.length} available` : day.slots.length ? 'Fully unavailable' : 'Closed'}{maintenance > 0 && <><br />{maintenance} maintenance</>}</span></button>;
    })}</div>
  </section>;
}
