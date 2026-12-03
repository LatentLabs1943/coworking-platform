import type { Interval, Resource } from './types';
export const money = (value: string | number | null) => Number(value).toLocaleString('en-ET', { maximumFractionDigits: 2 });
export const eatDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const dateLabel = (value: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Addis_Ababa' }).format(new Date(value + '+03:00'));
export const values = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>;
export function interval(resource: Resource, start: string, duration: number): Interval {
  if (!start) throw new Error('Choose an available start time.');
  const end = new Date(new Date(start + '+03:00').getTime() + (duration + 180) * 60000).toISOString().slice(0, 16);
  return { type: resource.type, resource_pid: resource.pid, start_datetime: start, end_datetime: end };
}
