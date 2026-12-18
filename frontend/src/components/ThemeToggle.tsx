import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const storageKey = 'coworking-color-scheme';
function storedTheme(): Theme | null {
  try { const value = localStorage.getItem(storageKey); return value === 'light' || value === 'dark' ? value : null; }
  catch { return null; }
}
export function ThemeToggle() {
  const [preference, setPreference] = useState(storedTheme);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  const theme: Theme = preference || (systemDark ? 'dark' : 'light');
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const updateSystem = () => setSystemDark(media?.matches ?? false);
    const updateStorage = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) setPreference(storedTheme()); };
    updateSystem(); media?.addEventListener('change', updateSystem);
    window.addEventListener('storage', updateStorage);
    return () => { media?.removeEventListener('change', updateSystem); window.removeEventListener('storage', updateStorage); };
  }, []);
  useEffect(() => { document.documentElement.dataset.colorScheme = theme; }, [theme]);
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setPreference(next);
    try { localStorage.setItem(storageKey, next); } catch { /* The current tab still works when storage is unavailable. */ }
  }
  return <button type="button" aria-label="Dark mode" aria-pressed={theme === 'dark'} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink motion-safe:transition-colors hover:bg-lilac" onClick={toggle}>
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-5">
      {theme === 'dark' ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> : <path d="M20.7 13.1A8.5 8.5 0 0 1 10.9 3.3a8.5 8.5 0 1 0 9.8 9.8Z" />}
    </svg>
  </button>;
}
