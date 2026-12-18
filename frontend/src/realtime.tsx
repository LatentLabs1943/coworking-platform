import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { api } from './api';

export interface RealtimeConfig { key: string; host: string; port: number; scheme: 'http' | 'https' }
interface Listener { changed: () => void; status: (ready: boolean) => void }
export function createRealtimeClient(config: RealtimeConfig) {
  const pusher = new Pusher(config.key, { cluster: 'mt1', wsHost: config.host, wsPort: config.port, wssPort: config.port, forceTLS: config.scheme === 'https', enabledTransports: ['ws', 'wss'], disableStats: true,
    channelAuthorization: { customHandler: ({ socketId, channelName }, callback) => {
      void api<{ auth: string }>('/api/realtime/auth', 'POST', { socket_id: socketId, channel_name: channelName })
        .then(data => callback(null, data)).catch(() => callback(new Error('Channel authorization unavailable.'), null));
    } },
  });
  const echo = new Echo({ broadcaster: 'reverb', key: config.key, client: pusher, withoutInterceptors: true });
  const channels = new Map<string, { listeners: Set<Listener>; ready: boolean }>();
  const stateChanged = ({ current }: { current: string }) => {
    if (current !== 'connected') channels.forEach(entry => { entry.ready = false; entry.listeners.forEach(listener => listener.status(false)); });
  };
  pusher.connection.bind('state_change', stateChanged);
  return {
    subscribe(name: string, listener: Listener) {
      let entry = channels.get(name);
      if (!entry) {
        entry = { listeners: new Set(), ready: false }; channels.set(name, entry);
        const current = entry;
        echo.private(name).listen('.availability.changed', () => current.listeners.forEach(value => value.changed()))
          .subscribed(() => { current.ready = true; current.listeners.forEach(value => { value.status(true); value.changed(); }); })
          .error(() => { current.ready = false; current.listeners.forEach(value => value.status(false)); });
      }
      entry.listeners.add(listener); listener.status(entry.ready);
      return () => { entry.listeners.delete(listener); if (!entry.listeners.size) { echo.leave(name); channels.delete(name); } };
    },
    disconnect() { pusher.connection.unbind('state_change', stateChanged); echo.disconnect(); channels.clear(); },
  };
}
type Client = ReturnType<typeof createRealtimeClient>;
const Realtime = createContext<Client | null>(null);
export function RealtimeProvider({ userPid, config, children }: { userPid: string | null; config?: RealtimeConfig | null; children: ReactNode }) {
  const [current, setCurrent] = useState<{ owner: string; client: Client } | null>(null);
  const key = config?.key, host = config?.host, port = config?.port, scheme = config?.scheme;
  useEffect(() => {
    if (!userPid || !key || !host || !port || !scheme) { setCurrent(null); return; }
    let client: Client;
    try { client = createRealtimeClient({ key, host, port, scheme }); } catch { setCurrent(null); return; }
    setCurrent({ owner: userPid, client });
    return () => client.disconnect();
  }, [userPid, key, host, port, scheme]);
  return <Realtime.Provider value={current?.owner === userPid && key ? current.client : null}>{children}</Realtime.Provider>;
}

export function useRealtimeRefresh(channel: string | null, onChange: () => void) {
  const client = useContext(Realtime), callback = useRef(onChange), [ready, setReady] = useState(false);
  callback.current = onChange;
  useEffect(() => {
    setReady(false); if (!channel) return;
    let active = true, timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (!active || document.visibilityState === 'hidden') return;
      // Coalesce a burst of events, but always re-fetch the authoritative state.
      clearTimeout(timer); timer = setTimeout(() => { if (active) callback.current(); }, 150);
    };
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    const unsubscribe = client?.subscribe(channel, { changed: refresh, status: value => { if (active) setReady(value); } });
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', visible);
    return () => { active = false; clearTimeout(timer); unsubscribe?.(); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visible); };
  }, [channel, client]);
  return client ? (ready ? 'Live updates connected' : 'Live updates paused · refresh to check') : 'Refreshes when you return · manual refresh available';
}
