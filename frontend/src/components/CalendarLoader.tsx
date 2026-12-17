import { lazy, Suspense } from 'react';
const Calendar = lazy(() => import('./AvailabilityCalendar').then(module => ({ default: module.AvailabilityCalendar })));
export function AvailabilityCalendar(props: Parameters<typeof import('./AvailabilityCalendar').AvailabilityCalendar>[0]) {
  return <Suspense fallback={<p role="status" className="panel">Opening your calendar…</p>}><Calendar {...props} /></Suspense>;
}
