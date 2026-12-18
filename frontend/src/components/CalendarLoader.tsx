import { lazy, Suspense } from 'react';
import { RecoveryBoundary } from './RecoveryBoundary';
const Calendar = lazy(() => import('./AvailabilityCalendar').then(module => ({ default: module.AvailabilityCalendar })));
export function AvailabilityCalendar(props: Parameters<typeof import('./AvailabilityCalendar').AvailabilityCalendar>[0]) {
  return <RecoveryBoundary calendar><Suspense fallback={<p role="status" className="panel">Opening your calendar…</p>}><Calendar {...props} /></Suspense></RecoveryBoundary>;
}
