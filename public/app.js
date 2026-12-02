import {$,state,api,close,run,notice} from './core.js';
import {bindAuth,refreshUser,authForm} from './auth.js';
import {catalog,details,bookingForm,bookings,cancelForm} from './member.js';
import {studio,renderStudio,selectedSpace,editSpace,editResource,taxonomy} from './studio.js';
async function navigate(view) {
    if(view==='manage'&&(!state.user||!['admin','space_manager'].includes(state.user.role))) {authForm();return;}
    state.currentView=view;
    for(const name of ['explore','bookings','manage']) $('#'+name+'-view').hidden=name!==view;
    document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
    if(view==='explore') await catalog();
    if(view==='bookings') await bookings();
    if(view==='manage') await studio();
    $('#main').focus({preventScroll:true});
}
$('#close-modal').onclick=close;
$('#modal').addEventListener('close',()=>{$('#modal-content').onclick=null;});
$('#filters').onsubmit=e=>{e.preventDefault();run(e.submitter,()=>catalog());};
$('#filters').onreset=()=>setTimeout(()=>run(null,()=>catalog()),0);
$('#managed-space').onchange=()=>run(null,()=>renderStudio());
$('#new-space').onclick=()=>editSpace();
document.addEventListener('navigate',e=>run(null,()=>navigate(e.detail)));
document.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    const d=button.dataset;
    if(d.view) run(button,()=>navigate(d.view));
    if(d.details) details(d.details);
    if(d.book) run(button,()=>bookingForm(d.book));
    if(d.action==='login'&&!button.closest('#account')) authForm();
    if(d.catalogPage) run(button,()=>catalog(Number(d.catalogPage)));
    if(d.bookingPage) run(button,()=>bookings(Number(d.bookingPage)));
    if(d.studioPage) run(button,()=>renderStudio(Number(d.studioPage)));
    if(d.cancel) cancelForm(d.cancel,()=>state.currentView==='manage'?renderStudio():bookings(state.bookingPage));
    if(d.editSpace) editSpace(d.editSpace);
    if(d.newResource) editResource(d.newResource);
    if(d.editResource) {const a=selectedSpace()?.resources.find(a=>a.pid===d.editResource);if(a)editResource(a.type,a.pid);}
    if(d.taxonomy) taxonomy(d.taxonomy);
});
await run(null,async()=>{
    await refreshUser();bindAuth();await catalog();
    const saved=sessionStorage.getItem('coworking:after-auth');sessionStorage.removeItem('coworking:after-auth');
    if(saved&&state.user) {try{const after=JSON.parse(saved);if(after.resource)await bookingForm(after.resource);}catch{notice('Choose your resource to continue booking.');}}
});
