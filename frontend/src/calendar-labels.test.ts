import { expect, it } from 'vitest';
import { calendarEventLabel, calendarPeriodTitle } from './components/AvailabilityCalendar';

it('names the complete week across a year boundary', () => {
  expect(calendarPeriodTitle('timeGridWeek', '2026-12-28', '2027-01-04', 'Dec 2026 – Jan 2027'))
    .toBe('28 Dec 2026 – 3 Jan 2027');
});

it('names the selected day and retains the month title', () => {
  expect(calendarPeriodTitle('timeGridDay', '2026-12-23', '2026-12-24', 'December 23, 2026'))
    .toBe('Wednesday, 23 December 2026');
  expect(calendarPeriodTitle('dayGridMonth', '2026-11-30', '2027-01-04', 'December 2026'))
    .toBe('December 2026');
});

it('distinguishes repeated grid events by date, time, and availability state', () => {
  expect(calendarEventLabel('2026-12-23T09:00', '2026-12-23T09:30', 'available'))
    .toBe('Available, Wednesday, 23 December 2026, 09:00–09:30 EAT');
  expect(calendarEventLabel('2026-12-24T09:00', '2026-12-24T09:30', 'available'))
    .toBe('Available, Thursday, 24 December 2026, 09:00–09:30 EAT');
  expect(calendarEventLabel('2026-12-23T10:00', '2026-12-23T11:00', 'reserved'))
    .toBe('Booked, Wednesday, 23 December 2026, 10:00–11:00 EAT');
});
