import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { User } from '../types';
import { ErrorMessage, useTask } from './common';
import { InvoicePanel } from './InvoicePanel';
import type { PaymentOrder } from './InvoicePanel';
interface Subscription { id?: number; provider: string; status: string; current_period_end: string | null; cancel_at_period_end: boolean }
interface BillingData { local_amount: string; global_amount: string; local_enabled: boolean; global_enabled: boolean; active: boolean; subscriptions: Subscription[]; invoices: PaymentOrder[] }
interface Insights { reservations: number; confirmed: number; quoted_etb_minor: number; verified_etb_minor: number; verified_usd_minor: number; note: string }
export function Billing({ user, onLogin }: { user: User | null; onLogin: () => void }) {
  const [data, setData] = useState<BillingData | null>(null), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<PaymentOrder | null>(null), [consent, setConsent] = useState(false), [insights, setInsights] = useState<Insights | null>(null);
  const task = useTask(), operator = user?.role === 'admin' || user?.role === 'space_manager';
  useEffect(() => {
    setData(null); setInsights(null); setSelected(null); setError(''); if (!user) return;
    const controller = new AbortController();
    void api<BillingData>('/api/billing','GET',undefined,controller.signal).then(result => {
      if (controller.signal.aborted) return; setData(result); setSelected(result.invoices.find(i => i.status === 'unpaid') || null);
      if (result.active && operator) void api<Insights>('/api/billing/insights','GET',undefined,controller.signal).then(v=>{if(!controller.signal.aborted)setInsights(v);}).catch(e=>{if(!controller.signal.aborted&&!aborted(e))setError(errorMessage(e));});
    }).catch(e=>{if(!controller.signal.aborted&&!aborted(e))setError(errorMessage(e));});
    return () => controller.abort();
  }, [user?.pid, user?.role, operator, revision]);
  if (!user) return <section className="empty"><h1 className="page-title">Studio software plans.</h1><p>Sign in to manage your software invoices and subscription.</p><button className="button button-dark" onClick={onLogin}>Sign in</button></section>;
  const create = (method: 'local' | 'global') => void task.run(async () => {
    const invoice = await api<PaymentOrder>('/api/billing/invoices','POST',{method,consent});
    setSelected(invoice); setData(current => current ? {...current,invoices:[invoice,...current.invoices.filter(i=>i.pid!==invoice.pid)]} : current);
  });
  return <section><div className="section-heading"><div><p className="eyebrow text-purple">ROOM TO RUN YOUR STUDIO</p><h1 className="page-title">Software & billing.</h1></div><button className="button" disabled={task.busy} onClick={()=>setRevision(v=>v+1)}>Refresh billing</button></div>
    <ErrorMessage message={error || task.error}/>{!data && !error && <p role="status">Loading your billing workspace…</p>}
    {data && <>
      <div className="mb-6 grid gap-5 lg:grid-cols-2"><article className="panel border-purple! bg-[#faf9ff]!">
        <p className="eyebrow text-purple">STUDIO PLUS</p><h2 className="mb-3 text-3xl">A clearer view of your workday.</h2>
        <p className="mb-4">Software tools for space operators: a scoped reservation overview and CSV reports. Desk and room reservations are purchased separately.</p>
        <ul className="mb-5 list-disc space-y-2 pl-5 text-sm"><li>Reservation and quoted-amount summaries for spaces you manage.</li><li>Verified ETB and USD totals shown separately.</li><li>Download up to 1,000 recent reservations without member notes or email addresses.</li></ul>
        <p className="rounded-xl bg-ink p-4 text-sm text-white">Portfolio demo. Use Polar sandbox test details only; do not send real Telebirr payments.</p>
        <p className="helper mt-4">An expired plan closes reports. Existing reservations, history and studio-management access remain available.</p>
      </article><article className="panel"><p className="eyebrow">YOUR ACCESS</p><h2 className="mb-3 text-2xl">{data.active ? 'Studio Plus is active.' : 'No active software plan.'}</h2>
        {data.subscriptions.map((s,index)=><div className="mb-4 rounded-xl border border-line p-4" key={s.id ?? index}><p className="font-semibold capitalize">{s.provider === 'telebirr' ? 'Local · Telebirr' : 'Global · Polar sandbox'} · {s.status.replaceAll('_',' ')}</p>{s.current_period_end && <p className="helper">Period ends {new Date(s.current_period_end).toLocaleString('en-GB',{timeZone:'Africa/Addis_Ababa'})} EAT.</p>}<p className="helper">{s.provider === 'telebirr' ? 'Manual renewal. No automatic wallet debit.' : s.cancel_at_period_end ? 'Renewal cancelled; access ends with the paid period.' : 'Test subscription renews monthly until cancelled in Polar sandbox.'}</p></div>)}
        {data.subscriptions.some(s=>s.provider==='polar') && <button className="button mb-4" disabled={task.busy} onClick={()=>void task.run(async()=>{const result=await api<{url:string}>('/api/billing/portal','POST',{});if(!result.url.startsWith('https://sandbox.polar.sh/'))throw new Error('Unexpected portal destination.');window.location.assign(result.url);})}>Manage Polar sandbox subscription</button>}
        {operator ? <><label className="mb-4 flex flex-row! items-start gap-2"><input className="mt-1 w-auto! shrink-0" type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I want a demo software invoice. Global checkout shares my account identifier with Polar; I will use sandbox test details only.</span></label><div className="grid gap-3"><button className="button" disabled={task.busy || !consent || !data.local_enabled} onClick={()=>create('local')}>Local · {data.local_amount} ETB / month</button><button className="button button-dark" disabled={task.busy || !consent || !data.global_enabled} onClick={()=>create('global')}>Global · ${data.global_amount} USD / month</button></div><p className="helper mt-3">Separate demo prices, not a currency conversion. Local buys one month; Global is a monthly sandbox subscription. Sandbox tax may be added at checkout.</p>{!data.global_enabled && <p className="helper">Global checkout awaits secure Polar sandbox setup.</p>}{!data.local_enabled && <p className="helper">Local receipt verification is not configured. Do not send money.</p>}</> : <p>New software plans are available to space managers and administrators. You can still review your own billing history.</p>}
      </article></div>
      {selected && <section className="panel mb-6"><h2 className="mb-4 text-xl">Software invoice</h2><InvoicePanel key={selected.pid} order={selected} localEnabled={data.local_enabled} onUpdated={()=>setRevision(v=>v+1)}/></section>}
      {insights && <section className="panel mb-6"><div className="mb-5 flex flex-wrap justify-between gap-3"><h2 className="text-2xl">Your studio overview</h2><a className="button" href="/api/billing/export">Download reservations CSV</a></div><dl className="grid gap-4 sm:grid-cols-3">{[['Reservations',String(insights.reservations)],['Confirmed',String(insights.confirmed)],['Confirmed quotes (ETB)',(insights.quoted_etb_minor/100).toFixed(2)],['Verified receipts (ETB)',(insights.verified_etb_minor/100).toFixed(2)],['Paid sandbox invoices (USD)',(insights.verified_usd_minor/100).toFixed(2)]].map(([label,value])=><div className="rounded-xl bg-[#faf9ff] p-4" key={label}><dt className="helper">{label}</dt><dd className="font-display text-2xl">{value}</dd></div>)}</dl><p className="helper mt-4">{insights.note}</p></section>}
      <section className="panel"><h2 className="mb-4 text-2xl">Recent software invoices</h2>{data.invoices.length ? <ul className="grid gap-3">{data.invoices.map(i=><li key={i.pid}><button className="button w-full justify-between! text-left" onClick={()=>setSelected(i)}><span>{i.amount} {i.currency} · {i.provider === 'polar' ? 'Polar sandbox':'Telebirr'}</span><span className="capitalize">{i.status.replaceAll('_',' ')}</span></button></li>)}</ul> : <p>No software invoices yet.</p>}</section>
    </>}
  </section>;
}
