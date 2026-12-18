import { useEffect, useState } from 'react';
import { api, aborted, errorMessage } from '../api';
import type { Booking, Page } from '../types';
import { Dialog, ErrorMessage, Pagination, useTask } from './common';

interface FeedbackItem { pid: string; booking_pid: string; resource_name: string; rating: number; comment: string; ai_consent: boolean; sentiment: string | null; evidence: string[] | null; analysis_model: string | null; can_delete: boolean }
interface FeedbackPage extends Page<FeedbackItem> { ai_enabled: boolean; remaining: number; summary: { count: number; average_rating: number | null; sentiment_counts: Record<string, number> } }
export function FeedbackDialog({ booking, onClose, onSaved }: { booking: Booking; onClose: () => void; onSaved: () => void }) {
  const [rating, setRating] = useState('5'), [comment, setComment] = useState(''), [consent, setConsent] = useState(false);
  const task = useTask();
  return <Dialog title="How was your workday?" kicker="YOUR EXPERIENCE MATTERS" onClose={onClose}><p className="dialog-description">{booking.resource.name} · {booking.resource.space_name}<br />Feedback is private to you and the operators of this space.</p>
    <form className="form-stack" onSubmit={e => { e.preventDefault(); void task.run(async () => { await api('/api/bookings/' + booking.pid + '/feedback', 'POST', { rating: Number(rating), comment, ai_consent: consent }); onSaved(); }); }}>
      <label>Your rating<select value={rating} onChange={e => setRating(e.target.value)} disabled={task.busy}>{[5, 4, 3, 2, 1].map(n => <option value={n} key={n}>{'★'.repeat(n)} · {n} out of 5</option>)}</select></label>
      <label>Your feedback<textarea value={comment} onChange={e => setComment(e.target.value)} minLength={20} maxLength={1600} required disabled={task.busy} placeholder="What worked well? What could make your next visit better?" /></label><p className="helper text-xs">20–1,600 characters. Please leave out contact details and sensitive personal information.</p>
      <label className="flex-row items-start rounded-xl border border-line bg-lilac p-4 font-normal"><input className="mt-1 size-4 shrink-0" type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={task.busy} /><span>Allow optional AI sentiment analysis of this comment. If you or the space operator later choose “Analyze tone”, only the comment is sent to Google Gemini Free. Google may use Free-tier inputs to improve its products. Saving alone does not contact Google.</span></label>
      <p className="helper text-xs">AI labels are suggestions and may be wrong. They never affect reservations, payments or account access. You can delete your feedback and its analysis from your reservations.</p><ErrorMessage message={task.error} /><button className="button button-dark" disabled={task.busy}>{task.busy ? 'Saving…' : 'Save feedback'}</button>
    </form></Dialog>;
}
export function FeedbackPanel({ spacePid, revision = 0 }: { spacePid?: string; revision?: number }) {
  const [page, setPage] = useState(1), [result, setResult] = useState<FeedbackPage | null>(null), [refresh, setRefresh] = useState(0), [error, setError] = useState(''), [loading, setLoading] = useState(true), [confirmDelete, setConfirmDelete] = useState('');
  const task = useTask();
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(''); setResult(null);
    void api<FeedbackPage>('/api/feedback?' + new URLSearchParams({ page: String(page), ...(spacePid ? { space_pid: spacePid } : {}) }), 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [spacePid, page, revision, refresh]);
  return <section className="mt-10 border-t border-line pt-8" aria-label="Reservation feedback" aria-busy={loading || task.busy}>
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><p className="eyebrow text-purple">LISTEN. LEARN. MAKE ROOM.</p><h2 className="mb-2">{spacePid ? 'Member feedback.' : 'Your feedback.'}</h2><p className="helper max-w-2xl">{spacePid ? 'Private feedback from completed visits to this space. AI describes the text’s tone; it does not judge the member.' : 'Share feedback from a completed, confirmed reservation above. AI analysis is optional.'}</p></div><button className="button" disabled={loading || task.busy} onClick={() => setRefresh(n => n + 1)}>Refresh feedback</button></div>
    <ErrorMessage message={error || task.error} />{loading && <p role="status">Loading feedback…</p>}
    {result && <><div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3"><div className="rounded-xl bg-lilac p-4"><strong className="block font-display text-2xl">{result.summary.count}</strong><span className="helper text-xs">Completed-visit reviews</span></div><div className="rounded-xl bg-soft-green p-4"><strong className="block font-display text-2xl">{result.summary.average_rating == null ? '—' : Number(result.summary.average_rating).toFixed(1)} <small className="text-sm">/ 5</small></strong><span className="helper text-xs">Member ratings</span></div><div className="col-span-2 rounded-xl border border-line p-4 sm:col-span-1"><p className="helper text-xs">Analyzed feedback only</p><p className="mt-1 text-sm capitalize">{Object.entries(result.summary.sentiment_counts).map(([key, count]) => `${key}: ${count}`).join(' · ')}</p></div></div>
      <p className="helper mb-5 text-xs">{result.ai_enabled ? `${result.remaining} free AI attempts remaining today for this account or the shared demo. Failures count; all AI features share this allowance.` : 'AI is unavailable. Written feedback remains available.'}</p>
      {result.data.map(item => <article key={item.pid} className="mb-4 rounded-2xl border border-line bg-surface p-5 sm:p-6"><div className="mb-3 flex flex-wrap justify-between gap-2"><h3 className="mb-0 text-base">{item.resource_name}</h3><span aria-label={`${item.rating} out of 5 stars`} className="tracking-wider text-purple">{'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}</span></div><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{item.comment}</p>
        {item.sentiment && <div className="mt-4 rounded-xl bg-lilac p-4"><p className="mb-2 text-sm"><strong className="capitalize">{item.sentiment}</strong> <span className="text-muted">· AI tone suggestion, not a decision</span></p>{item.evidence?.map(quote => <blockquote className="mb-2 border-l-2 border-purple pl-3 text-sm leading-relaxed" key={quote}>“{quote}”</blockquote>)}<p className="helper text-xs">Quotes match the original comment. The interpretation can still be wrong.</p></div>}
        <div className="mt-4 flex flex-wrap items-center gap-3">{!item.sentiment && <>{item.ai_consent ? <button className="button" disabled={task.busy || !result.ai_enabled || result.remaining < 1} onClick={() => void task.run(async () => { await api('/api/feedback/' + item.pid + '/analyze', 'POST', { consent: true }); setRefresh(n => n + 1); })}>Analyze tone</button> : <p className="helper text-xs">AI analysis not permitted by the member.</p>}</>}{item.can_delete && (confirmDelete === item.pid ? <><span className="helper text-xs">Remove comment and analysis?</span><button className="button" disabled={task.busy} onClick={() => void task.run(async () => { await api('/api/feedback/' + item.pid, 'DELETE'); setConfirmDelete(''); setRefresh(n => n + 1); })}>Yes, delete feedback</button><button className="text-button" disabled={task.busy} onClick={() => setConfirmDelete('')}>Keep feedback</button></> : <button className="text-button ml-auto" disabled={task.busy} onClick={() => setConfirmDelete(item.pid)}>Delete feedback</button>)}</div>
      </article>)}
      {!result.data.length && <div className="empty"><h3>No feedback yet.</h3><p>Feedback appears here after a member shares a completed visit.</p></div>}
      <Pagination page={result.current_page} last={result.last_page} onPage={setPage} busy={loading || task.busy} /></>}
  </section>;
}
