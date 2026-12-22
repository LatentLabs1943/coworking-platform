import { useEffect, useState } from 'react';
import { aborted, api, errorMessage } from '../api';
import type { Page, Resource, Space } from '../types';
import { money, values } from '../utils';
import { HeroPlan, SpacePlan } from './Artwork';
import { Dialog, ErrorMessage, HoursList, Pagination } from './common';

function resourceActionLabel(resource: Resource) {
  if (resource.status !== 'available') return 'Unavailable';
  return resource.hourly_rate === null ? 'Price unavailable' : 'View times';
}

export function Explore({ demo, onBook, onDetails }: { demo: boolean; onBook: (resource: Resource) => void; onDetails: (space: Space) => void }) {
  const defaults = { search: '', type: '', capacity: '1' };
  const [filters, setFilters] = useState(defaults), [page, setPage] = useState(1);
  const [result, setResult] = useState<Page<Space> | null>(null), [busy, setBusy] = useState(true), [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController(); setBusy(true); setError('');
    void api<Page<Space>>('/api/spaces?' + new URLSearchParams({ ...filters, page: String(page) }), 'GET', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(e => { if (!controller.signal.aborted && !aborted(e)) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [filters, page]);
  const visible = (result?.data || []).map(space => ({ ...space, resources: space.resources.filter(a => (!filters.type || a.type === filters.type) && a.capacity >= Number(filters.capacity)) })).filter(s => s.resources.length);
  return <section id="explore-view">
    <div className="grid overflow-hidden rounded-[18px] bg-brand text-white min-[651px]:min-h-[430px] min-[651px]:grid-cols-2">
      <div className="relative z-1 px-[25px] pt-[30px] pb-5 motion-safe:animate-arrive min-[651px]:py-[35px] min-[651px]:pr-0 min-[651px]:pl-[30px] min-[1001px]:pt-11 min-[1001px]:pl-11">
        <p className="eyebrow text-[10px] text-[#f1ecff] sm:text-xs">{demo ? 'PORTFOLIO DEMO · FICTIONAL SPACES' : 'A LITTLE SPACE. A LOT OF POSSIBILITY.'}</p>
        <h1 className="mb-5 font-display text-5xl leading-[1.07] font-medium tracking-[-.045em] min-[651px]:text-[clamp(40px,4.4vw,64px)]">Find your<br />working <em className="not-italic text-lime">rhythm.</em></h1>
        <p className="text-base leading-[1.7] text-[#f0ecfa] min-[651px]:text-[15px]">For the deep-focus mornings. The big-idea meetings.<br />Your next good workday starts here.</p>
        <div className="mt-5 flex items-center gap-[25px] text-xs leading-normal min-[651px]:mt-[30px]"><span className="whitespace-nowrap rounded-full border px-3 py-[9px] text-[11px] font-bold tracking-[.07em]">ADDIS ABABA · EAT</span><span>Desks &amp; meeting rooms<br />Book by the half hour</span></div>
      </div>
      <div className="relative flex max-h-[240px] -rotate-3 flex-col justify-center gap-2.5 px-[30px] pb-[22px] min-[651px]:max-h-none min-[651px]:px-3 min-[651px]:py-5 min-[1001px]:px-[26px] min-[1001px]:pt-8 min-[1001px]:pb-6 [&_svg]:max-h-[210px] [&_svg]:w-full [&_svg]:drop-shadow-[10px_14px_0_#5a4693] min-[651px]:[&_svg]:max-h-[330px]" aria-hidden="true"><span className="hidden font-display text-[10px] tracking-[.14em] text-[#f2eaff] min-[651px]:block">MAKE YOURSELF AT WORK.</span><HeroPlan /><span className="mt-2 hidden text-right font-display text-[10px] tracking-[.14em] text-[#f2eaff] min-[651px]:block">GOOD PEOPLE. BETTER POSSIBILITIES.</span></div>
    </div>
    <div className="section-heading"><div><p className="eyebrow">YOUR DAY, YOUR WAY</p><h2>Where will you work?</h2></div><span className="muted max-w-[90px] text-right text-xs sm:max-w-none sm:text-sm" role="status">{busy ? 'Finding spaces…' : `${visible.length} spaces on this page`}</span></div>
    <form id="filters" className="mb-7 flex flex-wrap items-end gap-3.5 rounded-xl border border-line bg-surface p-3.5 min-[651px]:flex-nowrap min-[651px]:gap-4 min-[651px]:p-[18px]" onSubmit={event => { event.preventDefault(); const data = values(event.currentTarget); setPage(1); setFilters({ search: data.search, type: data.type, capacity: data.capacity }); }} onReset={() => { setPage(1); setFilters(defaults); }}>
      <label className="basis-full min-[651px]:flex-2 min-[651px]:basis-0">Find your space<input name="search" type="search" placeholder="Name or neighborhood" maxLength={100} /></label>
      <label className="flex-1 basis-[40%] min-[651px]:basis-0">Resource<select name="type"><option value="">All spaces</option><option value="desk">Desk</option><option value="meeting_room">Meeting room</option></select></label>
      <label className="flex-1 basis-[40%] min-[651px]:basis-0">People<select name="capacity"><option value="1">Any capacity</option><option value="4">4+ people</option><option value="8">8+ people</option></select></label>
      <button className="button button-dark grow min-[651px]:grow-0" disabled={busy}>Find a space</button><button type="reset" className="text-button">Reset</button>
    </form>
    <ErrorMessage message={error} />
    <div aria-busy={busy}>{visible.map((space, index) => <article key={space.pid} aria-labelledby={`space-${space.pid}-title`} className="mb-6 grid overflow-hidden rounded-[14px] border border-line bg-surface motion-safe:animate-arrive min-[651px]:grid-cols-[210px_1fr] min-[1001px]:grid-cols-[260px_1fr]">
      <div className={`relative flex text-on-lime h-[150px] items-center justify-center overflow-hidden p-[25px] min-[651px]:h-auto min-[651px]:min-h-[280px] [&_svg]:h-[160px] [&_svg]:w-[210px] [&_svg]:-rotate-9 min-[651px]:[&_svg]:h-auto min-[651px]:[&_svg]:w-full ${index % 2 ? 'bg-[#e7edda]' : 'bg-[#e6e0f3]'}`} aria-hidden="true"><span className="absolute top-[19px] left-[19px] font-display text-[11px] tracking-[.08em]">SPACE TO THINK.</span><SpacePlan /></div>
      <div className="p-[22px] min-[651px]:px-7 min-[651px]:py-6"><div className="flex items-start justify-between gap-[15px]"><div><h3 id={`space-${space.pid}-title`} className="mb-[7px] text-[25px] min-[651px]:text-[26px]">{space.name}</h3><span className="text-sm text-muted">{space.location}</span></div><button className="text-button" aria-label={`Details for ${space.name}`} onClick={() => onDetails(space)}>Details</button></div>
        <p className="mt-4 mb-3 text-base leading-[1.7] text-muted">{space.description}</p><div className="tags">{space.amenities.map(a => <span className="tag" key={a.pid}>{a.name}</span>)}</div>
        {space.resources.map(a => <div className="resource-row" key={a.pid}><div className="min-w-0 flex-1"><h4>{a.name}</h4><small>{a.type === 'desk' ? `Desk · ${a.desk_type?.replaceAll('_', ' ')}` : `${a.capacity} people · Meeting room`}</small></div><span className="price">{a.hourly_rate === null ? 'Unpriced' : money(a.hourly_rate)}<small>ETB / hour</small></span><button className={`button ${a.status === 'available' && a.hourly_rate !== null ? 'button-lime' : ''}`} aria-label={`${resourceActionLabel(a)} for ${a.name} at ${space.name}`} disabled={busy || a.status !== 'available' || a.hourly_rate === null} onClick={() => onBook(a)}>{resourceActionLabel(a)}</button></div>)}
      </div>
    </article>)}</div>
    {!busy && !error && !visible.length && <div className="empty"><h3>No spaces match these filters.</h3><p>Try a different neighborhood, resource or capacity.</p></div>}
    {result && <Pagination page={result.current_page} last={result.last_page} onPage={setPage} busy={busy} />}
    <aside className="mt-[34px] flex items-center gap-[15px] rounded-xl bg-lilac p-5 sm:gap-6 sm:p-[26px]"><span className="text-4xl text-purple sm:text-[55px]" aria-hidden="true">✳</span><div><h3 className="mb-1.5 text-lg sm:text-xl">A simple way to settle in.</h3><p className="max-w-[680px] text-base leading-relaxed text-muted">{demo ? 'Try the complete booking flow with fictional spaces and example ETB prices. Reservations here are for demonstration only and do not provide access to a real workspace. No payments are collected.' : 'Choose your space, check the hours, make it yours. Every price is in ETB. Reservations are confirmed immediately; payment is arranged with the space.'}</p></div><span className="ml-auto hidden whitespace-nowrap rounded-full border px-3 py-[9px] text-[11px] font-bold tracking-[.07em] min-[1001px]:inline-block">NO ONLINE CHARGE</span></aside>
  </section>;
}

export function SpaceDetails({ space, onClose }: { space: Space; onClose: () => void }) {
  return <Dialog title={space.name} kicker="THE SPACE" onClose={onClose}><p className="dialog-description">{space.description}<br />{space.location}</p><h3>Opening hours · EAT</h3><HoursList hours={space.opening_hours} /><h3 className="mt-5">Amenities</h3><div className="tags">{space.amenities.map(a => <span className="tag" key={a.pid}>{a.name}</span>)}</div>{space.email && <p className="mb-3">Contact: <a className="underline" href={`mailto:${space.email}`}>{space.email}</a></p>}{space.phone && <p className="mb-3">Phone: {space.phone}</p>}{space.website?.startsWith('https://') && <p><a className="underline" href={space.website} target="_blank" rel="noopener noreferrer">Visit space website</a></p>}</Dialog>;
}
