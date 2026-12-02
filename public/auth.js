import {$,state,esc,api,modal,run,formData,close,notice} from './core.js';
export async function refreshUser() {
    state.user = await api('/api/user').catch(e=>{if(e.status!==401) throw e; return null;});
    $('#manage-nav').hidden=!state.user || !['admin','space_manager'].includes(state.user.role);
    $('#account').innerHTML=state.user?`<span>${esc(state.user.name)}</span><button class="text-button" data-action="logout">Sign out</button>`:'<button class="button dark" data-action="login">Sign in</button>';
}
export function authForm(mode='login',after) {
    const register=mode==='register',forgot=mode==='forgot',reset=mode==='reset';
    if(forgot && $('meta[name="recovery-enabled"]').content!=='true') {
        modal('Password recovery.', '<p class="dialog-description">Email delivery has not been configured for this studio. Contact the studio administrator for account recovery.</p>');return;
    }
    modal(register?'Make room for good work.':forgot?'Reset your password.':reset?'A fresh start.':'Welcome back.',`
      <p class="dialog-description">${register?'Create your member account to reserve desks and meeting rooms.':forgot?'Enter your email and we’ll send a reset link if an account exists.':reset?'Choose a new password for your account.':'Sign in to book your next workday.'}</p>
      <form id="auth-form" class="form-stack">${register?'<label>Your name<input name="name" autocomplete="name" maxlength="120" required></label>':''}
      <label>Email<input type="email" name="email" autocomplete="email" required></label>
      ${!forgot?`<label>Password<input type="password" name="password" autocomplete="${register||reset?'new-password':'current-password'}" ${register||reset?'minlength="12"':''} required></label>`:''}
      ${register||reset?'<label>Confirm password<input type="password" name="password_confirmation" autocomplete="new-password" minlength="12" required></label><p class="helper">Use at least 12 characters.</p>':''}
      <button class="button dark">${register?'Create account':forgot?'Send reset link':reset?'Save password':'Sign in'}</button></form>
      ${!reset?`<div class="form-actions"><button class="text-button" id="auth-switch">${register||forgot?'Back to sign in':'Create an account'}</button>${!register&&!forgot?'<button class="text-button" id="forgot-switch">Forgot password?</button>':''}</div>`:''}`);
    if(reset) $('#auth-form [name=email]').value=new URLSearchParams(location.search).get('email')||'';
    $('#auth-switch')?.addEventListener('click',()=>authForm(register||forgot?'login':'register',after));
    $('#forgot-switch')?.addEventListener('click',()=>authForm('forgot',after));
    $('#auth-form').addEventListener('submit',event=>{event.preventDefault();run(event.submitter,async()=>{
        const data=formData(event.target);
        if(reset) data.token=location.pathname.split('/').pop();
        await api(register?'/register':forgot?'/forgot-password':reset?'/reset-password':'/login','POST',data);
        if(forgot||reset) { close(); notice(forgot?'Check your email for a reset link.':'Password updated. Sign in with your new password.'); if(reset) history.replaceState(null,'','/'); return; }
        // A new session needs its new CSRF token; reload preserves cookie ownership.
        if(after) sessionStorage.setItem('coworking:after-auth',JSON.stringify(after));
        location.href='/';
    });});
}
export function bindAuth() {
    $('#account').addEventListener('click',event=>{
        const action=event.target.closest('[data-action]')?.dataset.action;
        if(action==='login') authForm();
        if(action==='logout') run(event.target,async()=>{await api('/logout','POST',{});location.href='/';});
    });
    if(location.pathname.startsWith('/password-reset/')) authForm('reset');
}
