import { calendarEvent } from '../calendar';
import type { Booking } from '../types';

export function CalendarLinks({ booking }: { booking: Booking }) {
  if (booking.status !== 'confirmed') return null;
  const event = calendarEvent(booking);
  function download() {
    const url = URL.createObjectURL(new Blob([event.ics], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'coworking-reservation.ics'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold text-purple">Add to your calendar</summary><p className="helper my-2">Create a calendar copy. Changes and cancellations do not sync. Google and Outlook receive event details only when you open their link.</p><div className="flex flex-wrap gap-2"><a className="button" href={event.google} target="_blank" rel="noopener noreferrer">Google Calendar</a><a className="button" href={event.outlook} target="_blank" rel="noopener noreferrer">Outlook</a><button className="button" type="button" onClick={download}>Download .ics</button></div><p className="helper mt-2">Import the .ics file in Apple Calendar or another calendar app.</p></details>;
}
