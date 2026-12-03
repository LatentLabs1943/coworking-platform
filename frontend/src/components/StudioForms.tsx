import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { days } from '../types';
import type { Facility, Hours, Manager, Resource, ResourceType, Space, Taxonomy } from '../types';
import { values } from '../utils';
import { Dialog, ErrorMessage, useTask } from './common';

function FacilityChecks({ items, chosen, name }: { items: Facility[]; chosen: Facility[]; name: string }) {
  return <div className="flex flex-wrap gap-3">{items.map(item => <label key={item.pid} className="flex-row items-center font-normal"><input className="w-auto" type="checkbox" name={name} value={item.pid} defaultChecked={chosen.some(c => c.pid === item.pid)} />{item.name}</label>)}</div>;
}
export function SpaceForm({ space, admin, managers, amenities, onClose, onSaved }: { space?: Space; admin: boolean; managers: Manager[]; amenities: Facility[]; onClose: () => void; onSaved: () => void }) {
  const task = useTask();
  return <Dialog title={space ? 'Edit your space.' : 'A new place to work.'} kicker="STUDIO SETTINGS" onClose={onClose}>
    <form className="form-stack" id="space-form" onSubmit={event => {
      event.preventDefault(); const form = event.currentTarget;
      void task.run(async () => {
        const data: Record<string, unknown> = values(form); const opening_hours: Hours = {};
        for (const day of days) {
          const text = String(data['hours_' + day]).trim(); delete data['hours_' + day];
          opening_hours[day] = text ? text.split(',').map(window => {
            const [open, close, ...rest] = window.trim().split('-');
            if (!open || !close || rest.length) throw new Error('Check the opening-hour format.');
            return { open: open.trim(), close: close.trim() };
          }) : [];
        }
        data.opening_hours = opening_hours; data.amenities = new FormData(form).getAll('amenity'); delete data.amenity;
        await api('/api/spaces' + (space ? '/' + space.pid : ''), space ? 'PUT' : 'POST', data); onSaved();
      });
    }}>
      <label>Space name<input name="name" defaultValue={space?.name || ''} maxLength={120} required /></label>
      <label>Location<input name="location" defaultValue={space?.location || ''} maxLength={160} required /></label>
      <label>Description<textarea name="description" defaultValue={space?.description || ''} maxLength={255} required /></label>
      <div className="row"><label>Status<select name="status" defaultValue={space?.status || 'active'}>{['active', 'inactive', 'pending'].map(status => <option key={status}>{status}</option>)}</select></label>{admin && <label>Manager<select name="manager_pid" defaultValue={space?.manager_pid || managers[0]?.pid || ''} required><option value="" disabled>Choose a manager</option>{managers.map(m => <option key={m.pid} value={m.pid}>{m.name}</option>)}</select></label>}</div>
      <div className="row"><label>Contact email<input type="email" name="email" defaultValue={space?.email || ''} maxLength={200} /></label><label>Phone<input name="phone" defaultValue={space?.phone || ''} maxLength={40} /></label></div>
      <label>Website (HTTPS)<input type="url" name="website" defaultValue={space?.website || ''} placeholder="https://…" maxLength={255} /></label>
      <h3>Opening hours · EAT</h3><p className="helper">Use 08:00-12:00, 13:00-19:00 for split windows. Leave blank for closed days. Use half-hour increments.</p>
      {days.map(day => <label key={day} className="grid grid-cols-[80px_1fr] items-center gap-2.5 capitalize sm:grid-cols-[90px_1fr]">{day}<input className="text-sm" name={'hours_' + day} defaultValue={(space?.opening_hours[day] || []).map(w => w.open + '-' + w.close).join(', ')} placeholder="Closed" aria-label={`${day} opening hours`} /></label>)}
      <h3>Amenities</h3><FacilityChecks items={amenities} chosen={space?.amenities || []} name="amenity" />
      <ErrorMessage message={task.error} /><div className="form-actions"><button className="button button-dark" disabled={task.busy}>{task.busy ? 'Saving…' : 'Save space'}</button></div>
    </form>
  </Dialog>;
}
export function ResourceForm({ space, type, resource, equipment, onClose, onSaved }: { space: Space; type: ResourceType; resource?: Resource; equipment: Facility[]; onClose: () => void; onSaved: () => void }) {
  const room = type === 'meeting_room', task = useTask();
  return <Dialog title={resource ? `Edit ${resource.name}` : room ? 'Add a meeting room.' : 'Add a desk.'} kicker="RESOURCES" onClose={onClose}>
    <form className="form-stack" id="resource-form" onSubmit={event => {
      event.preventDefault(); const form = event.currentTarget;
      void task.run(async () => {
        const data: Record<string, unknown> = { ...values(form), space_pid: space.pid };
        if (room) data.equipment = new FormData(form).getAll('equipment');
        await api('/api/' + (room ? 'meeting-rooms' : 'desks') + (resource ? '/' + resource.pid : ''), resource ? 'PUT' : 'POST', data); onSaved();
      });
    }}>
      <label>Name<input name="name" defaultValue={resource?.name || ''} maxLength={120} required /></label>
      <div className="row"><label>Hourly rate · ETB<input type="number" name="hourly_rate" min="0" max="99999.99" step="0.01" defaultValue={resource?.hourly_rate || ''} required /></label>
        {room ? <label>Capacity<input type="number" name="capacity" defaultValue={resource?.capacity || 4} min="1" max="500" required /></label> : <label>Desk type<select name="type" defaultValue={resource?.desk_type || 'hot_desk'}>{['hot_desk', 'dedicated_desk'].map(v => <option key={v} value={v}>{v.replaceAll('_', ' ')}</option>)}</select></label>}
      </div>
      {!room && <div className="row"><label>Day pass · ETB (optional)<input type="number" name="daily_rate" min="0" max="999999.99" step="0.01" defaultValue={resource?.daily_rate ?? ''} /></label><label>Month pass · ETB (optional)<input type="number" name="monthly_rate" min="0" max="999999.99" step="0.01" defaultValue={resource?.monthly_rate ?? ''} /></label></div>}
      {!room && <p className="helper">Leave a pass rate blank to disable that option. Existing reservations keep their original price.</p>}
      <label>Status<select name="status" defaultValue={resource?.status || 'available'}>{(room ? ['available', 'unavailable', 'maintenance'] : ['available', 'in_use', 'under_maintenance']).map(v => <option key={v} value={v}>{v.replaceAll('_', ' ')}</option>)}</select></label>
      <p className="helper">Only available resources accept new reservations. Changing status preserves existing reservations.</p>
      {room && <><h3>Equipment</h3><FacilityChecks items={equipment} chosen={resource?.equipment || []} name="equipment" /></>}
      <ErrorMessage message={task.error} /><div className="form-actions"><button className="button button-dark" disabled={task.busy}>{task.busy ? 'Saving…' : 'Save resource'}</button></div>
    </form>
  </Dialog>;
}
export function TaxonomyDialog({ kind, initialItems, onClose, onChanged }: { kind: Taxonomy; initialItems: Facility[]; onClose: () => void; onChanged: () => void }) {
  const [items, setItems] = useState(initialItems), [edit, setEdit] = useState<Facility | null>(null), [remove, setRemove] = useState<Facility | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const nameRef = useRef<HTMLInputElement>(null), task = useTask();
  useEffect(() => { if (edit) nameRef.current?.focus(); }, [edit]);
  async function refresh() { setItems(await api<Facility[]>('/api/' + kind)); setEdit(null); setRemove(null); setFormVersion(value => value + 1); onChanged(); }
  return <Dialog title={remove ? `Remove ${remove.name}?` : kind === 'amenities' ? 'Studio amenities.' : 'Room equipment.'} kicker="SHARED CATALOG" onClose={onClose}>
    {remove ? <><p className="dialog-description">This removes the shared item and its assignments from every space or room. Reservations are preserved.</p><div className="form-actions"><button className="button" disabled={task.busy} onClick={() => setRemove(null)}>Keep item</button><button className="button button-dark" disabled={task.busy} onClick={() => void task.run(async () => { await api(`/api/${kind}/${remove.pid}`, 'DELETE'); await refresh(); })}>Remove item</button></div></> : <>
      <div>{items.map(item => <div className="resource-row" key={item.pid}><div className="min-w-0 flex-1"><h4>{item.name}</h4><span className="helper">{item.description}</span></div><button className="button" disabled={task.busy} onClick={() => setEdit(item)}>Edit</button><button className="text-button" disabled={task.busy} onClick={() => { task.setError(''); setRemove(item); }}>Remove</button></div>)}</div>
      <h3 className="mt-5">{edit ? 'Edit item' : 'Add an item'}</h3><form key={(edit?.pid || 'new') + ':' + formVersion} className="form-stack" id="tax-form" onSubmit={event => {
        event.preventDefault(); const data = values(event.currentTarget);
        void task.run(async () => { await api(`/api/${kind}` + (edit ? '/' + edit.pid : ''), edit ? 'PUT' : 'POST', data); await refresh(); });
      }}><label>Name<input ref={nameRef} name="name" defaultValue={edit?.name || ''} maxLength={80} required /></label><label>Description<input name="description" defaultValue={edit?.description || ''} maxLength={255} /></label><button className="button button-dark" disabled={task.busy}>Save item</button>{edit && <button type="button" className="text-button" onClick={() => setEdit(null)}>Add a different item</button>}</form>
    </>}
    <ErrorMessage message={task.error} />
  </Dialog>;
}
