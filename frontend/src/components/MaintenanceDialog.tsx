import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { MaintenancePeriod, Resource } from '../types';
import { dateLabel, values } from '../utils';
import { Dialog, ErrorMessage, useTask } from './common';

export function MaintenanceDialog({ resource, onClose, onChanged }: { resource: Resource; onClose: () => void; onChanged: () => void }) {
  const [items, setItems] = useState<MaintenancePeriod[]>([]), [revision, setRevision] = useState(0), [error, setError] = useState(''), [busy, setBusy] = useState(true), [cancel, setCancel] = useState<string | null>(null), task = useTask();
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError('');
    void api<MaintenancePeriod[]>('/api/maintenance?' + new URLSearchParams({ type: resource.type, resource_pid: resource.pid }), 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setItems(data); }).catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [resource, revision]);
  function changed() { setRevision(value => value + 1); setCancel(null); onChanged(); }
  return <Dialog title="Make room for maintenance." kicker={resource.name} onClose={onClose}>
    <p className="dialog-description">Block a desk or room for repairs without changing its permanent status. Times are EAT. Existing reservations must be resolved first. Reasons are private to managers and administrators.</p>
    <ErrorMessage message={error} />{busy && <p role="status">Loading maintenance…</p>}
    <div>{items.map(item => <div className="resource-row flex-wrap" key={item.pid}><div className="min-w-0 flex-1 basis-full"><strong className="text-sm">{item.reason}</strong><p className="helper">{dateLabel(item.starts_at)} {item.starts_at.slice(11)} – {dateLabel(item.ends_at)} {item.ends_at.slice(11)}</p><span className="status">{item.cancelled_at ? 'cancelled' : 'scheduled'}</span></div>{!item.cancelled_at && (cancel === item.pid ? <><button className="button" disabled={task.busy} onClick={() => void task.run(async () => { await api(`/api/maintenance/${item.pid}/cancel`, 'POST', {}); changed(); })}>Confirm reopening</button><button className="text-button" onClick={() => setCancel(null)}>Keep maintenance</button></> : <button className="button" disabled={task.busy} onClick={() => setCancel(item.pid)}>Cancel maintenance</button>)}</div>)}</div>
    <h3 className="mt-6">Schedule a period</h3><form key={revision} className="form-stack" onSubmit={event => { event.preventDefault(); const data = values(event.currentTarget); void task.run(async () => { await api('/api/maintenance', 'POST', { ...data, type: resource.type, resource_pid: resource.pid }); changed(); }); }}>
      <label>Starts at · EAT<input type="datetime-local" step="1800" name="starts_at" required /></label><label>Ends at · EAT<input type="datetime-local" step="1800" name="ends_at" required /></label><label>Private reason<input name="reason" maxLength={255} required /></label><button className="button button-dark" disabled={task.busy || busy}>Schedule maintenance</button><ErrorMessage message={task.error} />
    </form>
  </Dialog>;
}
