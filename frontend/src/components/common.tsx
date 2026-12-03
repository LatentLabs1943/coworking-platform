import { Fragment, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { errorMessage } from '../api';
import { days } from '../types';
import type { Hours } from '../types';
export function useTask() {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const running = useRef(false);
  async function run(work: () => Promise<void>) {
    if (running.current) return;
    running.current = true; setBusy(true); setError('');
    try { await work(); } catch (e) { setError(errorMessage(e)); }
    finally { running.current = false; setBusy(false); }
  }
  return { busy, error, run, setError };
}
export function ErrorMessage({ message }: { message: string }) { return <p className="form-error" role="alert">{message}</p>; }
export function Dialog({ title, kicker = 'COWORKING', onClose, children }: { title: string; kicker?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = ref.current!; dialog.showModal();
    return () => { if (dialog.open) dialog.close(); if (opener?.isConnected) opener.focus(); };
  }, []);
  return <dialog ref={ref} id="modal" aria-labelledby="modal-title" onClose={onClose}>
    <div className="dialog-top"><p className="eyebrow">{kicker}</p><button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog">✕</button></div>
    <h2 id="modal-title">{title}</h2>{children}
  </dialog>;
}
export function HoursList({ hours }: { hours: Hours }) {
  return <dl className="hours-list">{days.map(day => <Fragment key={day}><dt>{day}</dt><dd>{(hours[day] || []).map(w => `${w.open}–${w.close}`).join(' / ') || 'Closed'}</dd></Fragment>)}</dl>;
}
export function Pagination({ page, last, onPage, busy = false }: { page: number; last: number; onPage: (page: number) => void; busy?: boolean }) {
  return last > 1 ? <div className="pagination"><button className="button" disabled={busy || page === 1} onClick={() => onPage(page - 1)}>Previous</button><span className="muted">Page {page} of {last}</span><button className="button" disabled={busy || page === last} onClick={() => onPage(page + 1)}>Next</button></div> : null;
}
