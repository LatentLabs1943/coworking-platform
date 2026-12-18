import { useEffect, useState } from 'react';
import { api, aborted, errorMessage } from '../api';
import { useRealtimeRefresh } from '../realtime';
import type { Page, Resource, Space } from '../types';
import { eatDate } from '../utils';
import { AvailabilityCalendar } from './CalendarLoader';
import { ErrorMessage, Pagination } from './common';

export function ReservationPlanner({ onBook, revision }: { onBook: (resource: Resource, start: string) => void; revision: number }) {
  const [result, setResult] = useState<Page<Space> | null>(null), [page, setPage] = useState(1), [selected, setSelected] = useState(''), [error, setError] = useState('');
  const [date, setDate] = useState(eatDate), [live, setLive] = useState(0);
  const resources = result?.data.flatMap(s => s.resources) || [];
  const resource = resources.find(r => r.pid === selected) || resources[0];
  const status = useRealtimeRefresh(resource ? 'availability.' + resource.space_pid : null, () => setLive(n => n + 1));
  useEffect(() => {
    const controller = new AbortController(); setError(''); setResult(null);
    void api<Page<Space>>('/api/spaces?page=' + page, 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); });
    return () => controller.abort();
  }, [page]);
  return <section className="mb-10" aria-label="Plan a reservation"><div className="grid gap-5 sm:grid-cols-[1fr_1fr] sm:items-end"><div><p className="eyebrow text-purple">FIND YOUR NEXT OPENING</p><h2 className="mb-2">A little more perspective.</h2><p className="helper">See the month. Plan the week. Make the day yours.</p></div><label>Desk or meeting room<select value={resource?.pid || ''} onChange={e => setSelected(e.target.value)} disabled={!result}>{resources.map(r => <option key={r.pid} value={r.pid}>{r.space_name} · {r.name}</option>)}</select></label></div>
    <ErrorMessage message={error} />{!result && !error && <p role="status">Loading spaces…</p>}
    {resource && <><p className="helper mt-4 text-xs" role="status">{status}</p><AvailabilityCalendar key={resource.pid} resource={resource} date={date} selected="" disabled={false} revision={revision + live} onRefresh={() => setLive(n => n + 1)} onChoose={(day, start) => { setDate(day); onBook(resource, start); }} /></>}
    {result && !resources.length && <p className="empty">No published resources on this page.</p>}
    {result && <Pagination page={result.current_page} last={result.last_page} onPage={setPage} />}
  </section>;
}
