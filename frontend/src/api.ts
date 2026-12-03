import type { Bootstrap } from './types';
let csrfToken = '';
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); this.name = 'ApiError'; }
}
export async function api<T>(path: string, method = 'GET', data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method, credentials: 'same-origin', signal, cache: 'no-store',
    headers: { Accept: 'application/json', ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}), 'X-CSRF-TOKEN': csrfToken },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({ message: 'The service returned an unexpected response. Please try again.' }));
  if (!response.ok) {
    const message = response.status === 419 ? 'Your session expired. Refresh this page before trying again.'
      : body.errors ? Object.values(body.errors as Record<string, string[]>).flat().join(' ') : body.message || 'Request failed.';
    throw new ApiError(message, response.status);
  }
  return body as T;
}
export async function bootstrap(signal?: AbortSignal): Promise<Bootstrap> {
  const data = await api<Bootstrap>('/bootstrap', 'GET', undefined, signal);
  csrfToken = data.csrf_token;
  return data;
}
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
export const aborted = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';
