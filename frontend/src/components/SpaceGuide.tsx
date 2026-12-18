import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { User } from '../types';
import { ErrorMessage, useTask } from './common';

interface Source { id: string; title: string; text: string; space_pid: string | null }
interface Meta { enabled: boolean; remaining: number; model: string; sources: Source[]; catalog_limited: boolean; draft_spaces: {pid:string;name:string}[] }
interface Answer { sources: Source[]; remaining: number; generated_at: string }
interface Draft { headline: string; body: string; review_required: boolean; sources: Source[]; remaining: number }
function Sources({sources,onExplore}:{sources:Source[];onExplore:()=>void}) {
  return <ul className="grid gap-3">{sources.map(s=><li className="rounded-xl border border-line bg-surface p-4" key={s.id}><h3 className="mb-2 font-semibold">{s.title}</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{s.text}</p>{s.space_pid && <button className="mt-3 text-sm font-semibold text-purple underline" onClick={onExplore}>Explore spaces &amp; check the calendar</button>}</li>)}</ul>;
}
function ListingDraft({space,onRemaining,onExplore,canGenerate,refreshRemaining}:{space:{pid:string;name:string};onRemaining:(n:number)=>void;onExplore:()=>void;canGenerate:boolean;refreshRemaining:()=>Promise<void>}) {
  const task=useTask(),[tone,setTone]=useState('calm'),[consent,setConsent]=useState(false),[draft,setDraft]=useState<Draft|null>(null),[headline,setHeadline]=useState(''),[body,setBody]=useState(''),[reviewed,setReviewed]=useState(false),[notice,setNotice]=useState('');
  return <section className="panel mt-6"><p className="eyebrow">YOUR LISTING, YOUR FINAL WORD</p><h2 className="mb-3 text-2xl">A draft for {space.name}.</h2><p className="helper mb-4">AI can invent details. Check every claim against the published sources. Nothing here saves or publishes a listing.</p>
    <form className="grid gap-4" onSubmit={e=>{e.preventDefault();void task.run(async()=>{setDraft(null);setReviewed(false);setNotice('');try {const result=await api<Draft>(`/api/ai/spaces/${space.pid}/draft`,'POST',{tone,consent});setDraft(result);setHeadline(result.headline);setBody(result.body);onRemaining(result.remaining);} finally {await refreshRemaining();}});}}>
      <label>Tone<select value={tone} disabled={task.busy} onChange={e=>{setTone(e.target.value);setDraft(null);setReviewed(false);}}><option value="calm">Calm</option><option value="friendly">Friendly</option><option value="concise">Concise</option></select></label>
      <label className="flex flex-row! items-start gap-2"><input type="checkbox" className="mt-1 w-auto!" checked={consent} disabled={task.busy} onChange={e=>setConsent(e.target.checked)}/><span>Send this published listing’s facts and chosen tone to Google Gemini. I understand free-tier content may be used to improve Google’s products.</span></label>
      <button className="button button-dark justify-self-start" disabled={task.busy || !consent || !canGenerate}>{task.busy ? 'Preparing a draft…':'Generate listing draft'}</button>
    </form><ErrorMessage message={task.error}/>
    {draft && <div className="mt-5 grid gap-4"><p className="font-semibold text-purple">Unpublished AI draft · human review required</p>
      <label>Draft headline<input value={headline} maxLength={90} onChange={e=>{setHeadline(e.target.value);setReviewed(false);setNotice('');}}/></label>
      <label>Draft description<textarea rows={5} value={body} maxLength={700} onChange={e=>{setBody(e.target.value);setReviewed(false);setNotice('');}}/></label>
      <details><summary className="cursor-pointer font-semibold">Check the supporting listing facts</summary><div className="mt-3"><Sources sources={draft.sources} onExplore={onExplore}/></div></details>
      <label className="flex flex-row! items-start gap-2"><input type="checkbox" className="mt-1 w-auto!" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/><span>I checked this wording against the listing facts and will review it again before publishing.</span></label>
      <button className="button justify-self-start" disabled={!reviewed || !headline.trim() || !body.trim() || task.busy} onClick={()=>void task.run(async()=>{await navigator.clipboard.writeText(headline.trim()+'\n\n'+body.trim());setNotice('Reviewed draft copied. Paste it into the normal listing editor when you are ready.');})}>Copy reviewed draft</button><p role="status" className="helper">{notice}</p>
    </div>}
  </section>;
}
export function SpaceGuide({user,onLogin,onExplore}:{user:User|null;onLogin:()=>void;onExplore:()=>void}) {
  const [meta,setMeta]=useState<Meta|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[question,setQuestion]=useState(''),[consent,setConsent]=useState(false),[answer,setAnswer]=useState<Answer|null>(null),[selected,setSelected]=useState('');const task=useTask();
  useEffect(()=>{if(!user)return;const controller=new AbortController();setMeta(null);setError('');void api<Meta>('/api/ai','GET',undefined,controller.signal).then(result=>{if(!controller.signal.aborted)setMeta(result);}).catch(e=>{if(!aborted(e))setError(errorMessage(e));});return()=>controller.abort();},[user?.pid,retry]);
  const remaining=(n:number)=>setMeta(old=>old?{...old,remaining:n}:old);
  const refreshRemaining=async()=>{try {const current=await api<Meta>('/api/ai');remaining(current.remaining);}catch {/* Keep the actual request error visible. */}};
  return <section><div className="section-heading"><div><p className="eyebrow">FIND YOUR PLACE, WITH CONTEXT</p><h1 className="page-title">The space guide.</h1></div></div>
    <p className="mb-6 max-w-2xl text-muted">Ask about published spaces or booking rules. AI selects source cards; the words on those cards come from the app. Relevance can still be wrong. Always check the calendar and final quote.</p>
    {!user ? <div className="panel"><p className="mb-4">Sign in to use the free demo guide and view its reference sources.</p><button className="button button-dark" onClick={onLogin}>Sign in</button></div> : <>
      <ErrorMessage message={error}/>{error && <button className="button" onClick={()=>setRetry(n=>n+1)}>Try loading the guide again</button>}{!meta && !error && <p role="status">Loading the published sources…</p>}
      {meta && <><div className="grid items-start gap-6 min-[1001px]:grid-cols-[1.1fr_0.9fr]"><div className="panel"><h2 className="mb-3 text-2xl">What do you have in mind?</h2>
        <p className="helper mb-4">{meta.enabled ? `${meta.remaining} free attempts left today for your account or the shared demo. Failures also count; short pauses may apply.`:'AI is not connected yet. The published reference cards below still work without sending anything to Google.'}</p>
        <div className="mb-4 flex flex-wrap gap-2">{['Where can a small team meet?','How do calendar copies work?','Can I cancel a reservation?'].map(q=><button className="button text-xs!" key={q} disabled={task.busy} onClick={()=>{setQuestion(q);setAnswer(null);}}>{q}</button>)}</div>
        <form className="grid gap-4" onSubmit={e=>{e.preventDefault();void task.run(async()=>{setAnswer(null);try {const result=await api<Answer>('/api/ai/guide','POST',{question:question.trim(),consent});setAnswer(result);remaining(result.remaining);} finally {await refreshRemaining();}});}}>
          <label>Your question<textarea required minLength={3} maxLength={600} rows={4} value={question} disabled={task.busy} onChange={e=>{setQuestion(e.target.value);setAnswer(null);}}/></label>
          <p className="helper">Do not enter private notes, payment references or personal information. Your question and a bounded set of published catalog/policy facts go to Google Gemini. Account details and reservation history are not added. Free-tier content may be used to improve Google’s products. <a href="https://aistudio.google.com/docs/terms" target="_blank" rel="noopener noreferrer" className="underline">Provider terms</a>.</p>
          <label className="flex flex-row! items-start gap-2"><input type="checkbox" className="mt-1 w-auto!" checked={consent} disabled={task.busy} onChange={e=>setConsent(e.target.checked)}/><span>I want to send this question and the published sources to Google Gemini.</span></label>
          <button className="button button-dark justify-self-start" disabled={!meta.enabled || meta.remaining===0 || !consent || question.trim().length<3 || task.busy}>{task.busy ? 'Finding relevant sources…':'Find source cards'}</button>
        </form><ErrorMessage message={task.error}/>
        {answer && <div className="mt-5" role="status"><h3 className="mb-3 font-semibold">AI-selected published sources</h3>{answer.sources.length ? <Sources sources={answer.sources} onExplore={onExplore}/> : <p>No supporting source was selected. Browse the reference or ask the studio; no answer has been invented.</p>}<p className="helper mt-3">A snapshot from when you asked. Open the catalog for current details; check the full stay before reserving.</p></div>}
      </div><aside className="panel"><p className="eyebrow">PUBLISHED REFERENCE · NO AI REQUEST</p><h2 className="mb-4 text-2xl">Start with the facts.</h2>{meta.catalog_limited && <p className="helper mb-3">This guide includes only the first eight published spaces. Explore the complete catalog for more.</p>}<div className="max-h-[650px] space-y-3 overflow-y-auto">{meta.sources.map(source=><details className="rounded-xl border border-line p-3" key={source.id}><summary className="cursor-pointer font-semibold">{source.title}</summary><p className="mt-3 whitespace-pre-wrap break-words text-sm">{source.text}</p></details>)}</div></aside></div>
      {meta.enabled && meta.draft_spaces.length>0 && <><label className="mt-8 block max-w-lg">Published listing to draft<select value={selected || meta.draft_spaces[0].pid} onChange={e=>setSelected(e.target.value)}>{meta.draft_spaces.map(s=><option key={s.pid} value={s.pid}>{s.name}</option>)}</select></label><ListingDraft key={selected || meta.draft_spaces[0].pid} space={meta.draft_spaces.find(s=>s.pid===selected) || meta.draft_spaces[0]} onRemaining={remaining} onExplore={onExplore} canGenerate={meta.remaining>0} refreshRemaining={refreshRemaining}/></>}
      </>}
    </>}
  </section>;
}
