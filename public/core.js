export const $ = (selector, root = document) => root.querySelector(selector);
export const state = {user:null,spaces:[], managed:[], currentView:'explore', resource:null, bookingPage:1};
export const esc = (value='') => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const money = value => Number(value).toLocaleString('en-ET',{maximumFractionDigits:2});
export const days = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
export const eatDate = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Addis_Ababa',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const dateLabel = value => new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Addis_Ababa'}).format(new Date(value+'+03:00'));
export async function api(path, method='GET', data) {
    const response = await fetch(path,{method,credentials:'same-origin',headers:{Accept:'application/json',...(data?{'Content-Type':'application/json'}:{}),'X-CSRF-TOKEN':$('meta[name="csrf-token"]').content},...(data?{body:JSON.stringify(data)}:{})});
    if(response.status===204) return null;
    const body = await response.json().catch(()=>({message:'The service returned an unexpected response. Please try again.'}));
    if(!response.ok) {
        const error = new Error(body.errors?Object.values(body.errors).flat().join(' '):(body.message || 'Request failed.'));
        error.status=response.status;
        if(response.status===419) error.message='Your session expired. Refresh this page before trying again.';
        throw error;
    }
    return body;
}
let noticeTimer;
export function notice(message) { $('#notice').textContent=message; clearTimeout(noticeTimer); noticeTimer=setTimeout(()=>$('#notice').textContent='',7000); }
export function modal(title,html,kicker='COWORKING') {
    $('#modal-content').onclick=null;
    $('#modal-kicker').textContent=kicker;
    $('#modal-content').innerHTML=`<h2 id="modal-title">${esc(title)}</h2>${html}`;
    $('#modal-error').textContent='';
    if(!$('#modal').open) $('#modal').showModal();
}
export function close() { $('#modal').close(); }
export async function run(button,work) {
    if(button) button.disabled=true;
    $('#modal-error').textContent='';
    try { await work(); } catch(error) { if($('#modal').open) $('#modal-error').textContent=error.message; else notice(error.message); }
    finally { if(button?.isConnected) button.disabled=false; }
}
export const formData = form => Object.fromEntries(new FormData(form));
export function hoursHTML(hours) { return `<dl class="hours-list">${days.map(day=>`<dt>${day}</dt><dd>${(hours[day]||[]).map(w=>`${esc(w.open)}–${esc(w.close)}`).join(' / ') || 'Closed'}</dd>`).join('')}</dl>`; }
export function pagination(page,last,attr) { return last>1?`<button class="button" ${attr}="${page-1}" ${page===1?'disabled':''}>Previous</button><span class="muted">Page ${page} of ${last}</span><button class="button" ${attr}="${page+1}" ${page===last?'disabled':''}>Next</button>`:''; }
