import { expect, it } from 'vitest';
import { calendarPeriodTitle } from './components/AvailabilityCalendar';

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
