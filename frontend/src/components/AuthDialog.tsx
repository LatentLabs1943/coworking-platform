import { useState } from 'react';
import { api, bootstrap } from '../api';
import type { AuthMode, Bootstrap } from '../types';
import { values } from '../utils';
import { Dialog, ErrorMessage, useTask } from './common';

export function AuthDialog({ initialMode = 'login', recoveryEnabled, onAuthenticated, onClose, notify }: {
  initialMode?: AuthMode; recoveryEnabled: boolean; onAuthenticated: (data: Bootstrap) => void; onClose: () => void; notify: (message: string) => void;
}) {
  const [mode, setMode] = useState(initialMode), task = useTask();
  const register = mode === 'register', forgot = mode === 'forgot', reset = mode === 'reset';
  const title = register ? 'Make room for good work.' : forgot ? 'Reset your password.' : reset ? 'A fresh start.' : 'Welcome back.';
  function change(next: AuthMode) { task.setError(''); setMode(next); }
  return <Dialog title={title} onClose={onClose}>
    {forgot && !recoveryEnabled ? <p className="dialog-description">Email delivery has not been configured for this studio. Contact the studio administrator for account recovery.</p> : <>
      <p className="dialog-description">{register ? 'Create your member account to reserve desks and meeting rooms.' : forgot ? 'Enter your email and we’ll send a reset link if an account exists.' : reset ? 'Choose a new password for your account.' : 'Sign in to book your next workday.'}</p>
      <form key={mode} id="auth-form" className="form-stack" onSubmit={event => {
        event.preventDefault(); const data = values(event.currentTarget);
        void task.run(async () => {
          if (reset) data.token = location.pathname.split('/').pop() || '';
          await api(register ? '/register' : forgot ? '/forgot-password' : reset ? '/reset-password' : '/login', 'POST', data);
          if (forgot || reset) {
            if (reset) history.replaceState(null, '', '/');
            onClose(); notify(forgot ? 'Check your email for a reset link.' : 'Password updated. Sign in with your new password.'); return;
          }
          onAuthenticated(await bootstrap());
        });
      }}>
        {register && <label>Your name<input name="name" autoComplete="name" maxLength={120} required /></label>}
        <label>Email<input type="email" name="email" autoComplete="email" defaultValue={reset ? new URLSearchParams(location.search).get('email') || '' : ''} required /></label>
        {!forgot && <label>Password<input type="password" name="password" autoComplete={register || reset ? 'new-password' : 'current-password'} minLength={register || reset ? 12 : undefined} required /></label>}
        {(register || reset) && <><label>Confirm password<input type="password" name="password_confirmation" autoComplete="new-password" minLength={12} required /></label><p className="helper">Use at least 12 characters.</p></>}
        <button className="button button-dark" disabled={task.busy}>{task.busy ? 'Please wait…' : register ? 'Create account' : forgot ? 'Send reset link' : reset ? 'Save password' : 'Sign in'}</button>
      </form>
    </>}
    {!reset && <div className="form-actions"><button className="text-button" disabled={task.busy} onClick={() => change(register || forgot ? 'login' : 'register')}>{register || forgot ? 'Back to sign in' : 'Create an account'}</button>{!register && !forgot && <button className="text-button" disabled={task.busy} onClick={() => change('forgot')}>Forgot password?</button>}</div>}
    <ErrorMessage message={task.error} />
  </Dialog>;
}
