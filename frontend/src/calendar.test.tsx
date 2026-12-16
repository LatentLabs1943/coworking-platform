import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { calendarEvent } from './calendar';
import { CalendarLinks } from './components/CalendarLinks';
import type { Booking, Resource } from './types';

const resource: Resource = { pid: 'desk-calendar', name: 'Focus desk', type: 'desk', desk_type: 'hot_desk', space_pid: 'space-one', space_name: 'Studio one', hourly_rate: '120.00', status: 'available', capacity: 1, equipment: [] };
const booking: Booking = { pid: 'booking-calendar', booking_reference: 'CW-CALENDAR', resource, start_datetime: '2027-01-01T01:00', end_datetime: '2027-01-01T02:00', total_amount: '120.00', currency: 'ETB', status: 'confirmed', notes: 'Private note must never leave the app', can_cancel: true, cancelled_at: null };

it('exports the same UTC interval to Google, Outlook and iCalendar across a year boundary', () => {
  const result = calendarEvent(booking);
  expect(new URL(result.google).searchParams.get('dates')).toBe('20261231T220000Z/20261231T230000Z');
  expect(new URL(result.outlook).searchParams.get('startdt')).toBe('2026-12-31T22:00:00.000Z');
  expect(result.ics).toContain('DTSTART:20261231T220000Z\r\nDTEND:20261231T230000Z');
  expect(result.ics).toContain('UID:booking-calendar@coworking.local');
  expect(JSON.stringify(result)).not.toContain(booking.notes);
});

it('escapes calendar text and folds UTF-8 lines without permitting injected events', () => {
  const result = calendarEvent({ ...booking, resource: { ...resource, name: 'ሰላም'.repeat(60) + '\r\nBEGIN:VEVENT;test,extra\\' } });
  const lines = result.ics.split('\r\n');
  expect(lines.filter(line => line === 'BEGIN:VEVENT')).toHaveLength(1);
  expect(lines.every(line => new TextEncoder().encode(line).length <= 75)).toBe(true);
  expect(result.ics.replace(/\r\n /g, '')).toContain('\\nBEGIN:VEVENT\\;test\\,extra\\\\');
});

it('keeps calendar exports off cancelled reservations and explains desk-pass access', () => {
  const { rerender } = render(<CalendarLinks booking={{ ...booking, status: 'cancelled' }} />);
  expect(screen.queryByText('Add to your calendar')).not.toBeInTheDocument();
  rerender(<CalendarLinks booking={booking} />);
  expect(screen.getByText('Add to your calendar')).toBeInTheDocument();
  expect(calendarEvent({ ...booking, rate_basis: 'month' }).ics.replace(/\r\n /g, '')).toContain('excluding breaks and closed days');
});

