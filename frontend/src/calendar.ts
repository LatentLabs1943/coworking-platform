import type { Booking } from './types';

// API booking times are explicitly EAT, independent of the browser's timezone.
const instant = (value: string) => new Date(value + '+03:00').toISOString();
const stamp = (value: string) => instant(value).replace(/[-:]/g, '').replace('.000', '');
const escapeText = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
function fold(line: string): string {
  let result = '', current = '', bytes = 0;
  for (const character of line) {
    const length = new TextEncoder().encode(character).length;
    if (bytes + length > 75) { result += current + '\r\n'; current = ' '; bytes = 1; }
    current += character; bytes += length;
  }
  return result + current;
}
export function calendarEvent(booking: Booking) {
  const title = `${booking.resource.name} · ${booking.resource.space_name}`;
  const details = `Coworking reservation ${booking.booking_reference}. Times shown in the app are EAT (UTC+3).${booking.rate_basis && booking.rate_basis !== 'hourly' ? ' Desk pass: workspace access is limited to opening hours, excluding breaks and closed days.' : ''} Calendar copies do not update automatically; remove them if your reservation is cancelled.`;
  const google = new URL('https://calendar.google.com/calendar/render');
  google.search = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${stamp(booking.start_datetime)}/${stamp(booking.end_datetime)}`, details, location: booking.resource.space_name }).toString();
  const outlook = new URL('https://outlook.live.com/calendar/0/deeplink/compose');
  outlook.search = new URLSearchParams({ subject: title, startdt: instant(booking.start_datetime), enddt: instant(booking.end_datetime), body: details, location: booking.resource.space_name }).toString();
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Coworking//Reservations//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${booking.pid}@coworking.local`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART:${stamp(booking.start_datetime)}`, `DTEND:${stamp(booking.end_datetime)}`, `SUMMARY:${escapeText(title)}`,
    `LOCATION:${escapeText(booking.resource.space_name)}`, `DESCRIPTION:${escapeText(details)}`, 'STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  return { google: google.href, outlook: outlook.href, ics };
}
