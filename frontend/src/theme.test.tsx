import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ThemeToggle } from './components/ThemeToggle';

let media: MediaQueryList;
beforeEach(() => {
  localStorage.clear(); delete document.documentElement.dataset.colorScheme;
  media = Object.assign(new EventTarget(), { matches: true, media: '(prefers-color-scheme: dark)' }) as MediaQueryList;
  vi.stubGlobal('matchMedia', () => media);
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); delete document.documentElement.dataset.colorScheme; });
function deviceTheme(dark: boolean) {
  act(() => { Object.defineProperty(media, 'matches', { value: dark, configurable: true }); media.dispatchEvent(new Event('change')); });
}

it('follows the device until the user chooses a theme, then remembers that choice after remount', async () => {
  const user = userEvent.setup(), view = render(<ThemeToggle />);
  expect(screen.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'true');
  deviceTheme(false); expect(document.documentElement.dataset.colorScheme).toBe('light');
  await user.click(screen.getByRole('button', { name: 'Dark mode' }));
  expect(localStorage.getItem('coworking-color-scheme')).toBe('dark');
  deviceTheme(false); expect(document.documentElement.dataset.colorScheme).toBe('dark');
  view.unmount(); render(<ThemeToggle />);
  expect(document.documentElement.dataset.colorScheme).toBe('dark');
});
it('syncs a preference from another tab and returns to the device setting when it is cleared', () => {
  localStorage.setItem('coworking-color-scheme', 'light'); render(<ThemeToggle />);
  expect(document.documentElement.dataset.colorScheme).toBe('light');
  act(() => { localStorage.setItem('coworking-color-scheme', 'dark'); window.dispatchEvent(new StorageEvent('storage', { key: 'coworking-color-scheme' })); });
  expect(document.documentElement.dataset.colorScheme).toBe('dark');
  act(() => { localStorage.clear(); window.dispatchEvent(new StorageEvent('storage', { key: null })); });
  deviceTheme(false); expect(document.documentElement.dataset.colorScheme).toBe('light');
});
it('can still toggle when browser storage is blocked', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
  const user = userEvent.setup(); render(<ThemeToggle />);
  await user.click(screen.getByRole('button', { name: 'Dark mode' }));
  expect(document.documentElement.dataset.colorScheme).toBe('light');
});
