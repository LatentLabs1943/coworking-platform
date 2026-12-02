import {$,state,esc,api,modal,close,run,notice,formData,days,hoursHTML,money} from './core.js';
import {bookings} from './member.js';
let amenities=[],equipment=[],managers=[];
export const selectedSpace = () => state.managed.find(s=>s.pid===$('#managed-space').value);
export async function studio() {
    if(!state.user || !['admin','space_manager'].includes(state.user.role)) throw new Error('Sign in as a space manager to open the studio.');
    // Read every catalog page: management must include inactive assigned spaces.
    let all=[],page=1,result;
    do {result=await api('/api/spaces?page='+page);all.push(...result.data);page++;}while(page<=result.last_page);
    state.managed=all.filter(s=>s.can_manage);
    [amenities,equipment]=await Promise.all([api('/api/amenities'),api('/api/equipment')]);
    if(state.user.role==='admin') managers=await api('/api/managers');
    const old=$('#managed-space').value;
    $('#managed-space').innerHTML=state.managed.map(s=>`<option value="${s.pid}">${esc(s.name)} · ${s.status}</option>`).join('');
    if(state.managed.some(s=>s.pid===old)) $('#managed-space').value=old;
    $('#new-space').hidden=state.user.role!=='admin';
    await renderStudio();
    $('#taxonomy-tools').innerHTML=state.user.role==='admin'?`<div class="panel"><h3>Shared catalog</h3><p class="helper">Amenities belong to spaces; equipment belongs to meeting rooms.</p><div class="studio-toolbar"><button class="button" data-taxonomy="amenities">Manage amenities</button><button class="button" data-taxonomy="equipment">Manage equipment</button></div></div>`:'';
}
export async function renderStudio(page=1) {
    const s=selectedSpace();
    if(!s) {$('#management').innerHTML='<div class="empty"><h3>No assigned spaces.</h3><p>An administrator can create a space and assign you as its manager.</p></div>';return;}
    $('#management').innerHTML=`<div class="studio-toolbar"><button class="button dark" data-edit-space="${s.pid}">Edit space & hours</button><button class="button" data-new-resource="desk">Add desk</button><button class="button" data-new-resource="meeting_room">Add meeting room</button></div><div class="studio-grid"><div class="panel"><h3>Resources & rates</h3>${s.resources.map(a=>`<div class="resource-row"><div><h4>${esc(a.name)}</h4><span class="helper">${esc(a.status.replaceAll('_',' '))} · ${a.capacity} ${a.capacity===1?'person':'people'}<br>${money(a.hourly_rate)} ETB / hour</span></div><button class="button" data-edit-resource="${a.pid}">Edit</button></div>`).join('')||'<p class="helper">Add your first desk or room.</p>'}</div><div class="panel"><h3>Opening hours · EAT</h3>${hoursHTML(s.opening_hours)}<p class="helper">Changes apply to new reservations. Existing reservations stay in the history and can be cancelled individually.</p></div></div><h2>Space reservations</h2><p class="helper">Reservations for this space. Member notes are visible to assigned managers.</p><div id="studio-bookings"></div>`;
    await bookings(page,s.pid,'#studio-bookings');
}
const checks=(items,chosen,name)=>`<div class="check-grid">${items.map(a=>`<label><input type="checkbox" name="${name}" value="${a.pid}" ${chosen.some(c=>c.pid===a.pid)?'checked':''}>${esc(a.name)}</label>`).join('')}</div>`;
export function editSpace(pid) {
    const s=state.managed.find(s=>s.pid===pid)||{name:'',location:'',description:'',status:'active',opening_hours:{},amenities:[]};
    modal(pid?'Edit your space.':'A new place to work.',`<form id="space-form" class="form-stack"><label>Space name<input name="name" value="${esc(s.name)}" maxlength="120" required></label><label>Location<input name="location" value="${esc(s.location)}" maxlength="160" required></label><label>Description<textarea name="description" maxlength="255" required>${esc(s.description)}</textarea></label><div class="row"><label>Status<select name="status">${['active','inactive','pending'].map(v=>`<option ${v===s.status?'selected':''}>${v}</option>`).join('')}</select></label>${state.user.role==='admin'?`<label>Manager<select name="manager_pid" required>${managers.map(m=>`<option value="${m.pid}" ${m.pid===s.manager_pid?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label>`:''}</div><div class="row"><label>Contact email<input type="email" name="email" value="${esc(s.email)}" maxlength="200"></label><label>Phone<input name="phone" value="${esc(s.phone)}" maxlength="40"></label></div><label>Website (HTTPS)<input type="url" name="website" value="${esc(s.website)}" placeholder="https://…" maxlength="255"></label><h3>Opening hours · EAT</h3><p class="helper">Use 08:00-12:00, 13:00-19:00 for split windows. Leave blank for closed days. Use half-hour increments.</p>${days.map(day=>`<label class="hour-input">${day}<input name="hours_${day}" value="${esc((s.opening_hours[day]||[]).map(w=>w.open+'-'+w.close).join(', '))}" placeholder="Closed" aria-label="${day} opening hours"></label>`).join('')}<h3>Amenities</h3>${checks(amenities,s.amenities,'amenity')}<div class="form-actions"><button class="button dark">Save space</button></div></form>`,'STUDIO SETTINGS');
    $('#space-form').onsubmit=event=>{event.preventDefault();run(event.submitter,async()=>{
        const form=event.target,data=formData(form),opening_hours={};
        for(const day of days) {
            const value=data['hours_'+day].trim(); delete data['hours_'+day];
            opening_hours[day]=value?value.split(',').map(w=>{const [open,end,...rest]=w.trim().split('-');if(!open||!end||rest.length) throw new Error('Check the opening-hour format.');return {open:open.trim(),close:end.trim()};}):[];
        }
        data.opening_hours=opening_hours;data.amenities=new FormData(form).getAll('amenity');delete data.amenity;
        await api('/api/spaces'+(pid?'/'+pid:''),pid?'PUT':'POST',data);close();notice('Space settings saved.');await studio();
    });};
}
export function editResource(type,pid) {
    const s=selectedSpace();if(!s)return;
    const a=s.resources.find(a=>a.pid===pid)||{name:'',hourly_rate:'',status:'available',capacity:4,desk_type:'hot_desk',equipment:[]};
    const room=type==='meeting_room';
    modal(pid?'Edit '+a.name:room?'Add a meeting room.':'Add a desk.',`<form id="resource-form" class="form-stack"><label>Name<input name="name" value="${esc(a.name)}" maxlength="120" required></label><div class="row"><label>Hourly rate · ETB<input type="number" name="hourly_rate" min="0" max="99999.99" step="0.01" value="${esc(a.hourly_rate)}" required></label>${room?`<label>Capacity<input type="number" name="capacity" value="${a.capacity}" min="1" max="500" required></label>`:`<label>Desk type<select name="type">${['hot_desk','dedicated_desk'].map(v=>`<option value="${v}" ${v===a.desk_type?'selected':''}>${v.replaceAll('_',' ')}</option>`).join('')}</select></label>`}</div><label>Status<select name="status">${(room?['available','unavailable','maintenance']:['available','in_use','under_maintenance']).map(v=>`<option value="${v}" ${v===a.status?'selected':''}>${v.replaceAll('_',' ')}</option>`).join('')}</select></label><p class="helper">Only available resources accept new reservations. Changing status preserves existing reservations.</p>${room?'<h3>Equipment</h3>'+checks(equipment,a.equipment,'equipment'):''}<div class="form-actions"><button class="button dark">Save resource</button></div></form>`,'RESOURCES');
    $('#resource-form').onsubmit=event=>{event.preventDefault();run(event.submitter,async()=>{
        const data=formData(event.target);data.space_pid=s.pid;
        if(room) data.equipment=new FormData(event.target).getAll('equipment');
        await api('/api/'+(room?'meeting-rooms':'desks')+(pid?'/'+pid:''),pid?'PUT':'POST',data);close();notice('Resource saved.');await studio();
    });};
}
export function taxonomy(kind) {
    const items=kind==='amenities'?amenities:equipment;
    modal(kind==='amenities'?'Studio amenities.':'Room equipment.',`<div>${items.map(a=>`<div class="resource-row"><div><h4>${esc(a.name)}</h4><span class="helper">${esc(a.description)}</span></div><button class="button" data-edit-tax="${a.pid}">Edit</button><button class="text-button" data-delete-tax="${a.pid}">Remove</button></div>`).join('')}</div><h3>Add an item</h3><form id="tax-form" class="form-stack"><label>Name<input name="name" maxlength="80" required></label><label>Description<input name="description" maxlength="255"></label><button class="button dark">Save item</button></form>`,'SHARED CATALOG');
    $('#tax-form').onsubmit=event=>{event.preventDefault();run(event.submitter,async()=>{const pid=event.target.dataset.pid;await api(`/api/${kind}${pid?'/'+pid:''}`,pid?'PUT':'POST',formData(event.target));await studio();taxonomy(kind);});};
    $('#modal-content').onclick=event=>{
        const edit=event.target.closest('[data-edit-tax]');
        if(edit){const item=items.find(a=>a.pid===edit.dataset.editTax);const f=$('#tax-form');f.dataset.pid=item.pid;f.elements.name.value=item.name;f.elements.description.value=item.description||'';f.elements.name.focus();}
        const remove=event.target.closest('[data-delete-tax]');
        if(remove) {const item=items.find(a=>a.pid===remove.dataset.deleteTax);modal('Remove '+item.name+'?',`<p class="dialog-description">This removes the shared item and its assignments from every space or room. Reservations are preserved.</p><button class="button dark" id="remove-tax-confirm">Remove item</button>`);$('#remove-tax-confirm').onclick=e=>run(e.target,async()=>{await api(`/api/${kind}/${item.pid}`,'DELETE');await studio();taxonomy(kind);});}
    };
}
