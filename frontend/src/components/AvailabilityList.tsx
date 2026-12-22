import type { CalendarInterval, CalendarState } from './AvailabilityCalendar';

const stateNames: Record<CalendarState, string> = {
  available: 'Available', reserved: 'Booked', maintenance: 'Maintenance',
  elapsed: 'Past time', unavailable: 'Unavailable',
};

function dayName(day: string) {
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
}

function piecesForDay(intervals: CalendarInterval[], day: string) {
  return intervals.filter(interval => interval.start.slice(0, 10) === day).flatMap(interval => {
    if (interval.state !== 'available') return [interval];
    const pieces: CalendarInterval[] = [];
    for (let start = interval.start; start < interval.end;) {
      const next = new Date(Date.parse(`${start}:00Z`) + 1_800_000).toISOString().slice(0, 16);
      const end = next < interval.end ? next : interval.end;
      pieces.push({ start, end, state: 'available' });
      start = end;
    }
    return pieces;
  });
}

export function AvailabilityList({ day, intervals, busy, error = '', disabled, minDate, maxDate, onDayChange, onChoose }: {
  day: string; intervals: CalendarInterval[]; busy: boolean; error?: string; disabled: boolean; minDate: string; maxDate: string;
  onDayChange: (day: string) => void; onChoose: (day: string, start: string) => void;
}) {
  const pieces = piecesForDay(intervals, day);
  const available = pieces.filter(piece => piece.state === 'available').length;
  const readableDay = dayName(day);
  return <details className="mx-4 mb-4 rounded-xl border border-line bg-surface px-4 py-3 sm:mx-5">
    <summary className="cursor-pointer font-semibold text-ink">Browse times as a list <span className="ml-2 text-xs font-normal text-muted">Keyboard-friendly view</span></summary>
    <div className="pt-4">
      <label className="block max-w-xs text-sm font-medium text-ink">Availability date
        <input type="date" className="mt-1" value={day} min={minDate} max={maxDate} disabled={disabled} onChange={event => { if (event.target.value) onDayChange(event.target.value); }} />
      </label>
      <p className="helper my-3 text-sm" role="status">{busy ? 'Loading times…' : error ? `Times could not be loaded for ${readableDay}. Use Refresh calendar to try again.` : `${available} available start ${available === 1 ? 'time' : 'times'} on ${readableDay}.`}</p>
      {!busy && !error && !pieces.length && <p className="helper text-sm">No opening hours on this date. Try another day.</p>}
      {!busy && !error && pieces.length > 0 && <ul className="grid gap-2 sm:grid-cols-2" aria-label={`Availability for ${readableDay}`}>
        {pieces.map(piece => {
          const time = `${piece.start.slice(11, 16)}–${piece.end.slice(11, 16)}`;
          return <li key={`${piece.start}-${piece.state}`} className="min-w-0">
            {piece.state === 'available'
              ? <button type="button" className="w-full rounded-lg border border-line bg-lime px-3 py-2 text-left text-sm font-semibold text-on-lime hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" aria-label={`${time} available on ${readableDay}`} disabled={disabled} onClick={() => onChoose(day, piece.start)}>{time} · Available</button>
              : <span className="block rounded-lg border border-line bg-lilac px-3 py-2 text-sm text-muted">{time} · {stateNames[piece.state]}</span>}
          </li>;
        })}
      </ul>}
      <p className="helper mt-3 text-xs">Times are in Addis Ababa (EAT). Choose a start time; your full stay and price are checked again before confirmation.</p>
    </div>
  </details>;
}
