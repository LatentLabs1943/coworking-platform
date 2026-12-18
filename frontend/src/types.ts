export type Role = 'member' | 'space_manager' | 'admin';
export interface User { pid: string; name: string; email: string; role: Role }
export interface Bootstrap { realtime?: { key: string; host: string; port: number; scheme: 'http' | 'https' } | null; csrf_token: string; user: User | null; demo_catalog: boolean; recovery_enabled: boolean }
export type ResourceType = 'desk' | 'meeting_room';
export interface Facility { pid: string; name: string; description?: string | null }
export interface Resource {
  pid: string; name: string; type: ResourceType; desk_type: 'hot_desk' | 'dedicated_desk' | null;
  space_pid: string; space_name: string; daily_rate?: string | null; monthly_rate?: string | null; hourly_rate: string | null; status: string; capacity: number; equipment: Facility[];
}
export const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type Day = typeof days[number];
export type Hours = Partial<Record<Day, { open: string; close: string }[]>>;
export interface Space {
  pid: string; name: string; location: string; description: string; status: 'active' | 'inactive' | 'pending';
  opening_hours: Hours; email: string | null; phone: string | null; website: string | null;
  can_manage: boolean; manager_pid: string | null; amenities: Facility[]; resources: Resource[];
}
export interface Page<T> { data: T[]; current_page: number; last_page: number }
export interface Slot { start: string; end: string; available: boolean; reason?: 'maintenance' | 'reserved' | null; total_amount: string }
export interface Availability { date: string; timezone: string; currency: string; slots: Slot[] }
export interface Quote { currency: string; minutes: number; hourly_rate: string; total_amount: string }
export interface Interval { type: ResourceType; resource_pid: string; start_datetime: string; end_datetime: string }
export interface Booking {
  feedback_pid?: string | null;
  payment_status?: 'paid' | 'unpaid' | 'review' | 'refunded' | 'refund_review' | null;
  pid: string; booking_reference: string; resource: Resource; start_datetime: string; end_datetime: string;
  rate_basis?: 'hourly' | 'day' | 'month'; total_amount: string; currency: string; status: string; notes: string | null; can_cancel: boolean; cancelled_at: string | null;
}
export type View = 'landing' | 'explore' | 'bookings' | 'manage' | 'admin' | 'billing' | 'guide';
export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';
export type Taxonomy = 'amenities' | 'equipment';
export type Manager = Pick<User, 'pid' | 'name' | 'role'>;

export interface PassQuote { rate_basis: 'day' | 'month'; total_amount: string; start_datetime: string; end_datetime: string; renewal_date: string | null }
export interface MaintenancePeriod { pid: string; starts_at: string; ends_at: string; reason: string; cancelled_at: string | null }
