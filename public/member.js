import {$,state,esc,money,api,modal,close,run,notice,formData,eatDate,dateLabel,hoursHTML,pagination} from './core.js';
import {authForm} from './auth.js';
const plan = `<svg viewBox="0 0 220 220" aria-hidden="true"><path d="M12 12h196v196H12Z" fill="#fbfafc" stroke="#242033" stroke-width="4"/><path d="M130 12v85h78M12 140h85v68" fill="none" stroke="#242033" stroke-width="4"/><g fill="#aa99d5" stroke="#242033" stroke-width="2"><rect x="37" y="40" width="65" height="26" rx="3"/><rect x="37" y="91" width="65" height="26" rx="3"/><rect x="133" y="146" width="48" height="26" rx="12"/></g><g fill="#d9e674" stroke="#242033" stroke-width="2"><circle cx="165" cy="51" r="21"/><circle cx="51" cy="176" r="16"/></g><g fill="#242033"><circle cx="52" cy="29" r="6"/><circle cx="88" cy="29" r="6"/><circle cx="52" cy="129" r="6"/><circle cx="151" cy="184" r="6"/><circle cx="175" cy="184" r="6"/></g></svg>`;
export async function catalog(page=1) {
    const filters=formData($('#filters'));
    const result=await api('/api/spaces?'+new URLSearchParams({search:filters.search,type:filters.type,capacity:filters.capacity,page}));
    state.spaces=result.data;
    const visible=result.data.map(s=>({...s,resources:s.resources.filter(a=>(!filters.type||a.type===filters.type)&&a.capacity>=Number(filters.capacity))})).filter(s=>s.resources.length);
    $('#result-count').textContent=`${visible.length} spaces on this page`;
    $('#spaces').innerHTML=visible.length?visible.map((s,i)=>`<article class="space-card"><div class="space-art ${i%2?'alt':''}"><span>SPACE TO THINK.</span>${plan}</div><div class="space-body"><div class="space-top"><div><h3>${esc(s.name)}</h3><span class="location">${esc(s.location)}</span></div><button class="text-button" data-details="${s.pid}">Details</button></div><p class="space-description">${esc(s.description)}</p><div class="tags">${s.amenities.map(a=>`<span class="tag">${esc(a.name)}</span>`).join('')}</div>${s.resources.map(a=>`<div class="resource-row"><div><h4>${esc(a.name)}</h4><small>${a.type==='desk'?'Desk · '+esc(a.desk_type.replaceAll('_',' ')):a.capacity+' people · Meeting room'}</small></div><span class="price">${a.hourly_rate===null?'Unpriced':money(a.hourly_rate)}<small>ETB / hour</small></span><button class="button ${a.status==='available'?'lime':''}" data-book="${a.pid}" ${a.status!=='available'||a.hourly_rate===null?'disabled':''}>${a.status==='available'?'View times':'Unavailable'}</button></div>`).join('')}</div></article>`).join(''):'<div class="empty"><h3>No spaces match these filters.</h3><p>Try a different neighborhood, resource or capacity.</p></div>';
    $('#catalog-pagination').innerHTML=pagination(result.current_page,result.last_page,'data-catalog-page');
}
export function details(pid) {
    const s=state.spaces.find(s=>s.pid===pid); if(!s) return;
    modal(s.name,`<p class="dialog-description">${esc(s.description)}<br>${esc(s.location)}</p><h3>Opening hours · EAT</h3>${hoursHTML(s.opening_hours)}<h3>Amenities</h3><div class="tags">${s.amenities.map(a=>`<span class="tag">${esc(a.name)}</span>`).join('')}</div>${s.email?`<p>Contact: <a href="mailto:${esc(s.email)}">${esc(s.email)}</a></p>`:''}${s.phone?`<p>Phone: ${esc(s.phone)}</p>`:''}${s.website?.startsWith('https://')?`<p><a href="${esc(s.website)}" target="_blank" rel="noopener noreferrer">Visit space website</a></p>`:''}`,'THE SPACE');
}
let availabilityVersion=0, quoteVersion=0, requestKey, quoteSnapshot;
export async function bookingForm(pid) {
    const asset=state.spaces.flatMap(s=>s.resources).find(a=>a.pid===pid);
    if(!asset) return;
    if(!state.user) { authForm('login',{resource:pid}); return; }
    state.resource=asset; requestKey=crypto.randomUUID(); quoteSnapshot=null;
    modal(asset.name,`<p class="dialog-description">${esc(asset.space_name)} · ${asset.capacity===1?'Desk':asset.capacity+' people'} · ${money(asset.hourly_rate)} ETB/hour<br>All dates and times are in Addis Ababa (EAT, UTC+3).</p>${asset.equipment.length?`<div class="tags">${asset.equipment.map(e=>`<span class="tag">${esc(e.name)}</span>`).join('')}</div>`:''}<form id="booking-form" class="form-stack"><label>Your workday<input type="date" name="date" min="${eatDate()}" value="${eatDate()}" required></label><div><span class="helper" id="slot-help">Choose a start time. Crossed-out times are reserved.</span><div id="slots" class="slots" aria-describedby="slot-help" aria-live="polite">Loading availability…</div></div><div class="row"><label>Start time<select name="start" required></select></label><label>Duration<select name="duration">${Array.from({length:16},(_,i)=>`<option value="${(i+1)*30}" ${i===1?'selected':''}>${(i+1)*30} minutes</option>`).join('')}</select></label></div><label>Note for the studio (optional)<textarea name="notes" maxlength="1000" placeholder="Anything we should know?"></textarea></label><div class="quote" aria-live="polite" id="quote"><span>Choose a start time to see your total.</span></div><p class="helper">No online payment is collected. Pay the space directly. Future reservations can be cancelled from your reservations.</p><button class="button dark" id="confirm-booking" disabled>Confirm reservation</button></form>`,'MAKE IT YOURS');
    const form=$('#booking-form');
    form.elements.date.addEventListener('change',()=>run(null,loadSlots));
    form.elements.start.addEventListener('change',()=>run(null,loadQuote));
    form.elements.duration.addEventListener('change',()=>run(null,loadQuote));
    $('#slots').addEventListener('click',event=>{const slot=event.target.closest('[data-start]');if(slot){form.elements.start.value=slot.dataset.start;run(null,loadQuote);}});
    form.addEventListener('submit',event=>{event.preventDefault();run(event.submitter,async()=>{
        const payload=bookingPayload();
        if(!quoteSnapshot || quoteSnapshot!==JSON.stringify(payload)) throw new Error('Check your updated quote before confirming.');
        const b=await api('/api/bookings','POST',{...payload,notes:form.elements.notes.value,request_key:requestKey});
        modal('Your workday is booked.',`<p class="dialog-description">${esc(b.resource.name)} at ${esc(b.resource.space_name)}</p><div class="panel"><p><strong>${dateLabel(b.start_datetime)}</strong> · ${b.start_datetime.slice(11)}–${b.end_datetime.slice(11)} EAT</p><p>${money(b.total_amount)} ETB · ${esc(b.status)}</p><p class="helper">Reference: ${esc(b.booking_reference)}</p></div><button class="button dark" id="show-my-bookings">View my reservations</button>`,'YOU’RE ALL SET');
        $('#show-my-bookings').onclick=()=>{close();document.dispatchEvent(new CustomEvent('navigate',{detail:'bookings'}));};
    });});
    await run(null,loadSlots);
}
function bookingPayload() {
    const form=$('#booking-form');
    const start=form.elements.start.value;
    if(!start) throw new Error('Choose an available start time.');
    const end=new Date(new Date(start+'+03:00').getTime()+Number(form.elements.duration.value)*60000);
    const local=new Date(end.getTime()+3*3600000).toISOString().slice(0,16);
    return {type:state.resource.type,resource_pid:state.resource.pid,start_datetime:start,end_datetime:local};
}
async function loadSlots() {
    const version=++availabilityVersion; ++quoteVersion;
    quoteSnapshot=null; $('#confirm-booking').disabled=true; $('#quote').textContent='Choose a start time to see your total.';
    const form=$('#booking-form'); form.elements.start.innerHTML=''; $('#slots').textContent='Loading availability…';
    const data=await api('/api/availability?'+new URLSearchParams({type:state.resource.type,resource_pid:state.resource.pid,date:form.elements.date.value}));
    if(version!==availabilityVersion||!form.isConnected) return;
    $('#slots').innerHTML=data.slots.length?data.slots.map(s=>`<button type="button" class="slot" data-start="${s.start}" aria-pressed="false" aria-label="${s.start.slice(11)} ${s.available?'available':'reserved'}" ${s.available?'':'disabled'}>${s.start.slice(11)}</button>`).join(''):'<span class="helper">No opening hours remain on this date. Try another day.</span>';
    form.elements.start.innerHTML='<option value="">Choose a start</option>'+data.slots.filter(s=>s.available).map(s=>`<option value="${s.start}">${s.start.slice(11)}</option>`).join('');
}
async function loadQuote() {
    const version=++quoteVersion, form=$('#booking-form');
    quoteSnapshot=null; $('#confirm-booking').disabled=true;
    document.querySelectorAll('[data-start]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.start===form.elements.start.value)));
    const payload=bookingPayload(); $('#quote').textContent='Checking your total…';
    try {
        const quote=await api('/api/quote','POST',payload);
        if(version!==quoteVersion||!form.isConnected) return;
        quoteSnapshot=JSON.stringify(payload); $('#modal-error').textContent='';
        $('#quote').innerHTML=`<span>${quote.minutes} minutes<br><small>${payload.start_datetime.slice(11)}–${payload.end_datetime.slice(11)} EAT</small></span><strong>${money(quote.total_amount)} <small>ETB</small></strong>`;
        $('#confirm-booking').disabled=false;
    } catch(error) { if(version===quoteVersion&&form.isConnected){$('#quote').textContent='That duration is unavailable. Try a shorter stay or a different start time.';throw error;} }
}
export function reservationHTML(b) {
    return `<article class="reservation"><div><h3>${esc(b.resource.name)}</h3><p>${esc(b.resource.space_name)} · ${dateLabel(b.start_datetime)}</p><p>${b.start_datetime.slice(11)}–${b.end_datetime.slice(11)} EAT · ${money(b.total_amount)} ETB</p><span class="helper">${esc(b.booking_reference)}</span>${b.notes?`<p class="helper">${esc(b.notes)}</p>`:''}</div><span class="status">${esc(b.status)}</span>${b.can_cancel?`<button class="button" data-cancel="${b.pid}">Cancel reservation</button>`:''}</article>`;
}
export async function bookings(page=1,spacePid=null,target='#bookings-content') {
    state.bookingPage=page;
    if(!state.user) { $(target).innerHTML='<div class="empty"><h3>Your next workday is waiting.</h3><p>Sign in to see and manage your reservations.</p><button class="button dark" data-action="login">Sign in</button></div>';return; }
    const result=await api('/api/bookings?'+new URLSearchParams({page,...(spacePid?{space_pid:spacePid}:{})}));
    $(target).innerHTML=result.data.length?result.data.map(reservationHTML).join(''):`<div class="empty"><h3>No reservations yet.</h3><p>${spacePid?'Reservations for this space will appear here.':'Find a space and make room for your next good workday.'}</p></div>`;
    $(target).innerHTML+=`<div class="pagination">${pagination(result.current_page,result.last_page,spacePid?'data-studio-page':'data-booking-page')}</div>`;
}
export function cancelForm(pid,after) {
    modal('Cancel this reservation?',`<p class="dialog-description">Your reserved time will be available to other members. The reservation remains in your history.</p><div class="form-actions"><button class="button" id="keep-reservation">Keep reservation</button><button class="button dark" id="cancel-reservation">Yes, cancel reservation</button></div>`);
    $('#keep-reservation').onclick=close;
    $('#cancel-reservation').onclick=event=>run(event.target,async()=>{await api(`/api/bookings/${pid}/cancel`,'POST',{});close();notice('Reservation cancelled. Your time has been released.');await after();});
}
