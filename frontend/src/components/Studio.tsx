import { FeedbackPanel } from './Feedback';
import { useRealtimeRefresh } from '../realtime';
import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Booking, Facility, Manager, Page, Resource, ResourceType, Space, Taxonomy, User } from '../types';
import { money } from '../utils';
import { ErrorMessage, HoursList, useTask } from './common';
import { Reservations } from './Reservations';

export interface StudioCatalog { amenities: Facility[]; equipment: Facility[]; managers: Manager[] }
export function Studio({ user, revision, onSpace, onResource, onTaxonomy, onCancel, onMaintenance, onAdmin }: {
  onMaintenance: (resource: Resource) => void; onAdmin: (mode: 'accounts' | 'mail') => void;
  user: User; revision: number; onSpace: (space: Space | undefined, catalog: StudioCatalog) => void;
  onResource: (space: Space, type: ResourceType, resource: Resource | undefined, catalog: StudioCatalog) => void;
  onTaxonomy: (kind: Taxonomy, catalog: StudioCatalog) => void; onCancel: (booking: Booking) => void;
}) {
  const diagnostic = useTask(), [probeNotice, setProbeNotice] = useState('');
  const [spaces, setSpaces] = useState<Space[]>([]), [selected, setSelected] = useState(''), [catalog, setCatalog] = useState<StudioCatalog>({ amenities: [], equipment: [], managers: [] });
  const [busy, setBusy] = useState(true), [error, setError] = useState('');
  const [liveRevision, setLiveRevision] = useState(0);
  const activePid = spaces.find(s => s.pid === selected)?.pid || spaces[0]?.pid;
  const liveStatus = useRealtimeRefresh(activePid ? 'studio.' + activePid : null, () => setLiveRevision(value => value + 1));
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError('');
    async function load() {
      const all: Space[] = []; let page = 1, result: Page<Space>;
      do { result = await api<Page<Space>>('/api/spaces?page=' + page, 'GET', undefined, controller.signal); all.push(...result.data); page++; } while (page <= result.last_page);
      const [amenities, equipment, managers] = await Promise.all([
        api<Facility[]>('/api/amenities', 'GET', undefined, controller.signal), api<Facility[]>('/api/equipment', 'GET', undefined, controller.signal),
        user.role === 'admin' ? api<Manager[]>('/api/managers', 'GET', undefined, controller.signal) : Promise.resolve([]),
      ]);
      if (!controller.signal.aborted) { setSpaces(all.filter(s => s.can_manage)); setCatalog({ amenities, equipment, managers }); }
    }
    void load().catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [user, revision, liveRevision]);
  const space = spaces.find(s => s.pid === selected) || spaces[0];
  return <section id="manage-view"><div className="section-heading"><div><p className="eyebrow">BEHIND THE GOOD WORK</p><h1 className="page-title">Studio desk.</h1></div>{user.role === 'admin' && <button className="button button-dark" disabled={busy} onClick={() => onSpace(undefined, catalog)}>New space</button>}</div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><p className="helper" role="status">{liveStatus}</p>{user.role === 'admin' && <button className="button" disabled={!space || diagnostic.busy} onClick={() => void diagnostic.run(async () => { setProbeNotice(''); await api('/api/admin/realtime/probe', 'POST', { space_pid: space!.pid }); setProbeNotice('Test refresh signal accepted. No reservation or email was created.'); })}>{diagnostic.busy ? 'Checking live updates…' : 'Test live updates'}</button>}</div><ErrorMessage message={diagnostic.error} /><p className="helper" role="status">{probeNotice}</p><ErrorMessage message={error} />{busy && <p className="helper" role="status">Refreshing your studio…</p>}
    <label className="mb-[25px] max-w-[460px]">Your space<select value={space?.pid || ''} disabled={busy || !spaces.length} onChange={e => setSelected(e.target.value)}>{!spaces.length && <option value="">No assigned spaces</option>}{spaces.map(s => <option key={s.pid} value={s.pid}>{s.name} · {s.status}</option>)}</select></label>
    {space ? <div aria-busy={busy}><div className="my-5 flex flex-wrap gap-3"><button className="button button-dark" disabled={busy} onClick={() => onSpace(space, catalog)}>Edit space &amp; hours</button><button className="button" disabled={busy} onClick={() => onResource(space, 'desk', undefined, catalog)}>Add desk</button><button className="button" disabled={busy} onClick={() => onResource(space, 'meeting_room', undefined, catalog)}>Add meeting room</button></div>
      <div className="grid gap-5 min-[1001px]:grid-cols-2"><div className="panel"><h3>Resources &amp; rates</h3>{space.resources.map(a => <div className="resource-row flex-wrap" key={a.pid}><div className="min-w-0 flex-1"><h4>{a.name}</h4><span className="helper">{a.status.replaceAll('_', ' ')} · {a.capacity} {a.capacity === 1 ? 'person' : 'people'}<br />{money(a.hourly_rate)} ETB / hour{a.daily_rate != null && <><br />{money(a.daily_rate)} ETB / day</>}{a.monthly_rate != null && <><br />{money(a.monthly_rate)} ETB / month</>}</span></div><button className="button" disabled={busy} onClick={() => onResource(space, a.type, a, catalog)}>Edit</button><button className="button" disabled={busy} onClick={() => onMaintenance(a)}>Maintenance</button></div>)}{!space.resources.length && <p className="helper">Add your first desk or room.</p>}</div>
        <div className="panel"><h3>Opening hours · EAT</h3><HoursList hours={space.opening_hours} /><p className="helper mt-4">Changes apply to new reservations. Existing reservations stay in the history and can be cancelled individually.</p></div></div>
      <h2>Space reservations</h2><p className="helper mb-4">Reservations for this space. Member notes are visible to assigned managers.</p><Reservations key={space.pid} user={user} spacePid={space.pid} revision={revision + liveRevision} onLogin={() => {}} onCancel={onCancel} />
      <FeedbackPanel key={space.pid + "feedback"} spacePid={space.pid} revision={revision} />
    </div> : !busy && <div className="empty"><h3>No assigned spaces.</h3><p>An administrator can create a space and assign you as its manager.</p></div>}
    {user.role === 'admin' && <div className="panel mt-5"><h3>Studio administration</h3><p className="helper">Amenities belong to spaces; equipment belongs to meeting rooms.</p><div className="my-5 flex flex-wrap gap-3"><button className="button" disabled={busy} onClick={() => onTaxonomy('amenities', catalog)}>Manage amenities</button><button className="button" disabled={busy} onClick={() => onTaxonomy('equipment', catalog)}>Manage equipment</button><button className="button" onClick={() => onAdmin('accounts')}>Manage accounts</button><button className="button" onClick={() => onAdmin('mail')}>Email delivery</button></div></div>}
  </section>;
}
