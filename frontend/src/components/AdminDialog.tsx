import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Page, Role, User } from '../types';
import { values } from '../utils';
import { Dialog, ErrorMessage, Pagination, useTask } from './common';

interface MailItem { pid: string; recipient: string; event: string; status: 'pending' | 'failed' | 'sent' | 'superseded'; attempts: number; reference: string }
export function AdminDialog({ mode, user, onClose, onChanged, embedded = false }: { embedded?: boolean; mode: 'accounts' | 'mail'; user: User; onClose: () => void; onChanged: () => void }) {
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0), [search, setSearch] = useState(''), [busy, setBusy] = useState(true), [error, setError] = useState('');
  const [accounts, setAccounts] = useState<Page<User> | null>(null), [mail, setMail] = useState<(Page<MailItem> & { enabled: boolean }) | null>(null), [edit, setEdit] = useState<User | null>(null), [retry, setRetry] = useState<MailItem | null>(null), task = useTask();
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError('');
    const query = new URLSearchParams({ page: String(page), ...(mode === 'accounts' ? { search } : {}) });
    void (mode === 'accounts' ? api<Page<User>>('/api/admin/users?' + query, 'GET', undefined, controller.signal).then(data => { if (!controller.signal.aborted) setAccounts(data); }) : api<Page<MailItem> & { enabled: boolean }>('/api/admin/booking-mail?' + query, 'GET', undefined, controller.signal).then(data => { if (!controller.signal.aborted) setMail(data); }))
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [mode, page, revision, search]);
  function changed() { setRevision(value => value + 1); onChanged(); }
  const title = mode === 'accounts' ? 'People behind the work.' : 'Reservation email delivery.';
  const content = <>
    <ErrorMessage message={error} />{busy && <p className="helper" role="status">Refreshing…</p>}
    {mode === 'accounts' ? <>
      <p className="dialog-description">Create accounts and manage their roles. Privilege changes require your current password. Reassign a manager’s spaces before removing their management access.</p>
      <form className="row mb-4" onSubmit={event => { event.preventDefault(); setPage(1); setSearch(values(event.currentTarget).search); }}><label>Find an account<input type="search" name="search" maxLength={100} placeholder="Name or email" /></label><button className="button self-end" disabled={busy}>Search accounts</button></form>
      {accounts?.data.map(account => <div className="resource-row flex-wrap" key={account.pid}><div className="min-w-0 flex-1"><strong>{account.name}</strong><p className="helper break-all">{account.email}</p><span className="status">{account.role.replaceAll('_', ' ')}</span></div><button className="button" disabled={busy || task.busy || account.pid === user.pid} onClick={() => { task.setError(''); setEdit(account); }}>{account.pid === user.pid ? 'Your account' : 'Change role'}</button></div>)}
      {accounts && <Pagination page={accounts.current_page} last={accounts.last_page} busy={busy} onPage={setPage} />}
      <h3 className="mt-6">{edit ? `Change ${edit.name}’s role` : 'Create an account'}</h3>
      <form key={(edit?.pid || 'new') + ':' + revision} className="form-stack" onSubmit={event => { event.preventDefault(); const data = values(event.currentTarget); void task.run(async () => { await api('/api/admin/users' + (edit ? '/' + edit.pid : ''), edit ? 'PATCH' : 'POST', data); setEdit(null); changed(); }); }}>
        {!edit && <><label>Name<input name="name" maxLength={120} required autoComplete="off" /></label><label>Email<input type="email" name="email" maxLength={255} required autoComplete="off" /></label></>}
        <label>Role<select name="role" defaultValue={edit?.role || 'space_manager'}>{(['member', 'space_manager', 'admin'] as Role[]).map(role => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}</select></label>
        {!edit && <><label>New account password<input type="password" name="password" minLength={12} autoComplete="new-password" required /></label><label>Confirm new account password<input type="password" name="password_confirmation" minLength={12} autoComplete="new-password" required /></label><p className="helper">Use a unique password of at least 12 characters. Share account access privately with its owner.</p></>}
        <label>Your current administrator password<input type="password" name="current_password" autoComplete="current-password" required /></label><button className="button button-dark" disabled={task.busy}>{task.busy ? 'Saving…' : edit ? 'Confirm role change' : 'Create account'}</button>{edit && <button type="button" className="text-button" onClick={() => setEdit(null)}>Back to account creation</button>}
      </form>
    </> : <>
      <p className="dialog-description">{mail?.enabled ? 'HTTPS delivery is configured. “Accepted” means the provider accepted the message; it does not guarantee inbox delivery.' : 'Live email is disabled until a verified sender and private API key are configured. Existing bookings will not generate historical emails when it is enabled.'}</p>
      {mail?.data.map(item => <div className="resource-row flex-wrap" key={item.pid}><div className="min-w-0 flex-1"><strong className="text-sm">{item.reference} · {item.event}</strong><p className="helper break-all">{item.recipient}</p><span className="status">{item.status === 'sent' ? 'Accepted by provider' : item.status}</span><span className="helper ml-2">{item.attempts} attempts</span></div>{['pending', 'failed'].includes(item.status) && <button className="button" disabled={!mail.enabled || task.busy || busy} onClick={() => { task.setError(''); setRetry(item); }}>Retry delivery</button>}</div>)}
      {!busy && !mail?.data.length && <p className="helper">No booking emails have been queued.</p>}
      {mail && <Pagination page={mail.current_page} last={mail.last_page} busy={busy} onPage={setPage} />}
      {retry && <form className="form-stack mt-5" onSubmit={event => { event.preventDefault(); const data = values(event.currentTarget); void task.run(async () => { const result = await api<MailItem>(`/api/admin/booking-mail/${retry.pid}/retry`, 'POST', data); setRetry(null); changed(); if (result.status === 'failed') task.setError('The provider did not accept this message. The reservation is unaffected.'); }); }}><p className="helper">Retry {retry.event} for {retry.reference} to {retry.recipient}. Provider retries can result in a duplicate if an earlier acceptance was not acknowledged.</p><label>Your current administrator password<input name="current_password" type="password" autoComplete="current-password" required /></label><button className="button button-dark" disabled={task.busy}>Confirm email retry</button><button type="button" className="text-button" onClick={() => setRetry(null)}>Keep unsent</button></form>}
    </>}
    <ErrorMessage message={task.error} />
  </>;
  return embedded ? <section className="panel"><p className="eyebrow text-purple">ADMINISTRATOR</p><h1 className="page-title mb-6">{title}</h1>{content}</section> : <Dialog title={title} kicker="ADMINISTRATOR" onClose={onClose}>{content}</Dialog>;
}
