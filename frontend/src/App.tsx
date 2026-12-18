import { RealtimeProvider } from './realtime';
import { Landing } from './components/Landing';
import { ReservationPlanner } from './components/ReservationPlanner';
import { Billing } from './components/Billing';
import { SpaceGuide } from './components/SpaceGuide';
import { AdminWorkspace } from './components/AdminWorkspace';
import { useEffect, useRef, useState } from 'react';
import { api, bootstrap, errorMessage } from './api';
import type { AuthMode, Booking, Bootstrap, Resource, ResourceType, Space, Taxonomy, View } from './types';
import { AdminDialog } from './components/AdminDialog';
import { MaintenanceDialog } from './components/MaintenanceDialog';
import { AuthDialog } from './components/AuthDialog';
import { BookingDialog } from './components/BookingDialog';
import { Explore, SpaceDetails } from './components/Explore';
import { CancelDialog, Reservations } from './components/Reservations';
import { Studio } from './components/Studio';
import type { StudioCatalog } from './components/Studio';
import { ResourceForm, SpaceForm, TaxonomyDialog } from './components/StudioForms';
import { ErrorMessage, useTask } from './components/common';
import { ThemeToggle } from './components/ThemeToggle';

type Modal = { kind: 'maintenance'; resource: Resource } | { kind: 'admin'; mode: 'accounts' | 'mail' } | { kind: 'auth'; mode: AuthMode; pending?: Resource; pendingStart?: string } | { kind: 'details'; space: Space } | { kind: 'booking'; resource: Resource; initialStart?: string } | { kind: 'cancel'; booking: Booking } | { kind: 'space'; space?: Space; catalog: StudioCatalog } | { kind: 'resource'; space: Space; type: ResourceType; resource?: Resource; catalog: StudioCatalog } | { kind: 'taxonomy'; taxonomy: Taxonomy; catalog: StudioCatalog };
const paths: Record<View, string> = { landing: '/', explore: '/spaces', bookings: '/reservations', manage: '/studio', admin: '/admin', billing: '/billing', guide: '/guide' };
const currentView = (): View => (Object.entries(paths).find(([, path]) => path === location.pathname)?.[0] as View) || 'explore';
export function App() {
  const [session, setSession] = useState<Bootstrap | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const [view, setView] = useState<View>(currentView), [modal, setModal] = useState<Modal | null>(null), [revision, setRevision] = useState(0), [notice, setNotice] = useState('');
  const main = useRef<HTMLElement>(null), task = useTask();
  useEffect(() => {
    const controller = new AbortController(); setError('');
    void bootstrap(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setSession(data);
      if (location.pathname.startsWith('/password-reset/')) setModal({ kind: 'auth', mode: 'reset' });
    }).catch(e => { if (!controller.signal.aborted) setError(errorMessage(e)); });
    return () => controller.abort();
  }, [retry]);
  useEffect(() => { const sync = () => { setView(currentView()); setModal(null); }; window.addEventListener('popstate', sync); return () => window.removeEventListener('popstate', sync); }, []);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 7000); return () => clearTimeout(timer); }, [notice]);
  const close = () => setModal(null);
  const changed = () => setRevision(value => value + 1);
  const saved = () => { changed(); close(); setNotice('Your changes have been saved.'); };
  function navigate(next: View) { history.pushState({}, '', paths[next]); setView(next); main.current?.focus({ preventScroll: true }); }
  function book(resource: Resource) { setModal(session?.user ? { kind: 'booking', resource } : { kind: 'auth', mode: 'login', pending: resource }); }
  const manager = session?.user && ['admin', 'space_manager'].includes(session.user.role);
  if (!session) return <main className="mx-auto max-w-[1180px] p-8"><a href="/" className="text-xl font-bold">co. COWORKING</a>{error ? <><ErrorMessage message={error} /><button className="button" onClick={() => setRetry(value => value + 1)}>Try again</button></> : <p role="status" className="mt-8">Making room for your next workday…</p>}</main>;
  return <RealtimeProvider userPid={session.user?.pid || null} config={session.realtime}><>
    <a className="fixed -top-20 left-4 z-50 rounded-lg bg-brand-ink p-3 text-white focus:top-4" href="#main">Skip to content</a>
    <header className="mx-auto flex max-w-[1340px] flex-wrap items-center justify-between gap-4 px-[5%] py-6 min-[1001px]:flex-nowrap">
      <a href="/" aria-label="Coworking home" className="flex items-center gap-3 font-display text-[15px] font-bold tracking-wider"><span className="grid size-[42px] place-items-center rounded-xl bg-brand text-[24px] tracking-normal text-white">co.</span><span>COWORKING<small className="mt-1 block text-[8px] tracking-[1.5px] text-muted">ROOM FOR GOOD WORK.</small></span></a>
      <nav aria-label="Main navigation" className="order-3 flex w-full flex-wrap justify-center gap-1 border-t border-line pt-3 min-[1001px]:order-none min-[1001px]:w-auto min-[1001px]:border-0 min-[1001px]:pt-0">{([['landing', 'Home'], ['explore', 'Explore spaces'], ['guide', 'Space guide'], ['bookings', 'My reservations'], ...(manager ? [[session.user?.role === 'admin' ? 'admin' : 'manage', session.user?.role === 'admin' ? 'Admin dashboard' : 'Manage studio'], ['billing', 'Software plan']] : [])] as [View, string][]).map(([name, label]) => <button key={name} aria-current={view === name ? 'page' : undefined} className={'rounded-lg px-3 py-2 text-[13px] font-semibold sm:px-4 ' + (view === name ? 'bg-lilac text-purple' : 'text-muted hover:bg-lilac hover:text-ink')} onClick={() => navigate(name)}>{label}</button>)}</nav>
      <div className="flex items-center gap-3"><ThemeToggle />{session.user ? <><span className="max-w-[130px] truncate text-sm" title={session.user.name}>{session.user.name}</span><button className="button" disabled={task.busy} onClick={() => void task.run(async () => { await api('/logout', 'POST', {}); setSession(await bootstrap()); navigate('landing'); close(); changed(); setNotice('You are signed out.'); })}>Sign out</button></> : <button className="button button-dark" onClick={() => setModal({ kind: 'auth', mode: 'login' })}>Sign in</button>}</div>
    </header>
    <main id="main" ref={main} tabIndex={-1} className="mx-auto min-h-[65vh] max-w-[1180px] px-5 pb-16 pt-5 outline-none sm:px-8">
      <ErrorMessage message={task.error} />
      {view === 'guide' && <SpaceGuide key={session.user?.pid || 'guest'} user={session.user} onLogin={() => setModal({kind:'auth',mode:'login'})} onExplore={() => navigate('explore')} />}
      {view === 'billing' && <Billing user={session.user} onLogin={() => setModal({kind:'auth',mode:'login'})} />}
      {view === 'landing' && <Landing demo={session.demo_catalog} onExplore={() => navigate('explore')} onSignIn={() => setModal({ kind: 'auth', mode: 'login' })} />}
      {view === 'admin' && session.user?.role !== 'admin' && <section className="empty"><p className="eyebrow text-purple">RESTRICTED WORKSPACE</p><h1 className="page-title">Administrator access required.</h1><p>Sign in with an administrator account to open this dashboard.</p>{!session.user && <button className="button button-dark" onClick={() => setModal({ kind: 'auth', mode: 'login' })}>Administrator sign in</button>}</section>}
      {view === 'explore' && <Explore key={revision} demo={session.demo_catalog} onBook={book} onDetails={space => setModal({ kind: 'details', space })} />}
      {view === 'bookings' && <section><div className="section-heading"><div><p className="eyebrow">ON YOUR CALENDAR</p><h1 className="page-title">Your reservations.</h1></div></div><ReservationPlanner revision={revision} onBook={(resource, initialStart) => setModal(session.user ? { kind: 'booking', resource, initialStart } : { kind: 'auth', mode: 'login', pending: resource, pendingStart: initialStart })} /><h2 className="mt-8">Your bookings &amp; receipts</h2><Reservations key={session.user?.pid || 'guest'} user={session.user} revision={revision} onLogin={() => setModal({ kind: 'auth', mode: 'login' })} onCancel={booking => setModal({ kind: 'cancel', booking })} /></section>}
      {view === 'manage' && manager && session.user && <Studio onMaintenance={resource => setModal({ kind: 'maintenance', resource })} onAdmin={mode => setModal({ kind: 'admin', mode })} user={session.user} revision={revision} onSpace={(space, catalog) => setModal({ kind: 'space', space, catalog })} onResource={(space, type, resource, catalog) => setModal({ kind: 'resource', space, type, resource, catalog })} onTaxonomy={(taxonomy, catalog) => setModal({ kind: 'taxonomy', taxonomy, catalog })} onCancel={booking => setModal({ kind: 'cancel', booking })} />}
      {view === 'manage' && !manager && <section className="empty"><h1 className="page-title">Studio access required.</h1><p>Sign in as an assigned space manager or administrator.</p></section>}
      {view === 'admin' && session.user?.role === 'admin' && <AdminWorkspace user={session.user} onChanged={changed}><Studio onMaintenance={resource => setModal({ kind: 'maintenance', resource })} onAdmin={mode => setModal({ kind: 'admin', mode })} user={session.user} revision={revision} onSpace={(space, catalog) => setModal({ kind: 'space', space, catalog })} onResource={(space, type, resource, catalog) => setModal({ kind: 'resource', space, type, resource, catalog })} onTaxonomy={(taxonomy, catalog) => setModal({ kind: 'taxonomy', taxonomy, catalog })} onCancel={booking => setModal({ kind: 'cancel', booking })} /></AdminWorkspace>}
      <p role="status" aria-live="polite" className={notice ? 'fixed right-5 bottom-5 z-30 max-w-[calc(100%_-_40px)] rounded-xl bg-brand-ink px-5 py-4 text-sm text-white shadow-xl' : 'sr-only'}>{notice}</p>
    </main>
    <footer className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-5 border-t border-line px-5 py-8 text-sm sm:px-8"><a className="font-display font-bold" href="/">co. <span className="ml-2 text-xs tracking-wider">COWORKING</span></a><p className="text-muted">Make room for your best work.</p><span className="text-[10px] tracking-wider text-muted">ADDIS ABABA · ETHIOPIA</span></footer>
    {modal?.kind === 'admin' && session.user?.role === 'admin' && <AdminDialog mode={modal.mode} user={session.user} onClose={close} onChanged={changed} />}
    {modal?.kind === 'maintenance' && <MaintenanceDialog resource={modal.resource} onClose={close} onChanged={changed} />}
    {modal?.kind === 'auth' && <AuthDialog initialMode={modal.mode} recoveryEnabled={session.recovery_enabled} onClose={close} notify={setNotice} onAuthenticated={data => { setSession(data); changed(); setModal(modal.pending ? { kind: 'booking', resource: modal.pending, initialStart: modal.pendingStart } : null); }} />}
    {modal?.kind === 'details' && <SpaceDetails space={modal.space} onClose={close} />}
    {modal?.kind === 'booking' && <BookingDialog initialStart={modal.initialStart} resource={modal.resource} demo={session.demo_catalog} onClose={close} onHistory={() => { close(); changed(); navigate('bookings'); }} />}
    {modal?.kind === 'cancel' && <CancelDialog booking={modal.booking} onClose={close} onSaved={saved} />}
    {modal?.kind === 'space' && <SpaceForm space={modal.space} admin={session.user?.role === 'admin'} managers={modal.catalog.managers} amenities={modal.catalog.amenities} onClose={close} onSaved={saved} />}
    {modal?.kind === 'resource' && <ResourceForm space={modal.space} type={modal.type} resource={modal.resource} equipment={modal.catalog.equipment} onClose={close} onSaved={saved} />}
    {modal?.kind === 'taxonomy' && <TaxonomyDialog kind={modal.taxonomy} initialItems={modal.catalog[modal.taxonomy]} onClose={close} onChanged={changed} />}
  </></RealtimeProvider>;
}
