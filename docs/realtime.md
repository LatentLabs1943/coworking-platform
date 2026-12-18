# Scoped real-time updates

Implementation uses Laravel broadcasting, Laravel Reverb and Laravel Echo with self-hosted protocol clients. Live status requires a successful authorized subscription. If the socket disconnects, booking operations remain protected by authoritative transactions, and reconnect/focus/manual refresh repairs missed invalidations.

## Behavior and privacy

- Booking creation/cancellation, maintenance, resource changes and space changes publish invalidations after database commit. Rolled-back transactions and idempotent booking/cancellation replays publish nothing.
- `private-availability.{space_pid}` is available to signed-in viewers of that space; inactive spaces require manager/admin access. `private-studio.{space_pid}` requires current assigned-manager/admin access. `private-reservations.{user_pid}` is owner-only. Authorization uses the same-origin session, CSRF protection, validated names/socket IDs and throttling.
- Socket payloads contain only `resource_pid` and resource `type` (both null for space-wide changes). No member names, emails, notes, maintenance reasons, references, prices or booking intervals are broadcast. Previously authorized sockets may continue receiving these minimal invalidations after a role change; every subsequent data fetch rechecks current API permissions. This transport never grants permission to fetch data.
- Browsers use one shared Echo connection per signed-in app instance, reference-count shared channels, debounce bursts, refresh on successful subscription/reconnection and on returning to a visible tab, and disconnect on sign-out. Booking calendars, authoritative full-stay quotes, pass quotes, personal reservation history and selected-studio views refresh from the API. Stale pass-quote revisions cannot be submitted while refreshing. Current form intent is retained for revalidation.
- A provider error cannot roll back a booking or maintenance change. Publishing is bounded by a two-second connection/three-second total timeout and logged without SDK response bodies. These are best-effort invalidations, not durable notifications: there is no event outbox, offline replay or guaranteed delivery. Reconnection/focus/manual refresh repairs missed signals. No queue worker or paid background service is used.
- Public discovery filters are refreshed through their existing navigation/search flow. There is no global broadcast of the catalog or private operations data.

## Self-hosted Reverb setup

The owner selected Laravel Reverb instead of hosted Pusher. No Pusher account, subscription, card, cluster or external provider API key is needed. Laravel Reverb and Echo speak the Pusher protocol, so `pusher-js` and the PHP signing client remain protocol libraries, not paid service connections. The browser connects only to this application's host.

The existing Render Free Docker service runs Nginx on port80, Apache/PHP on loopback8081, and Reverb on loopback8080. Supervisor restarts children and forwards shutdown signals. Nginx routes `/app/` WebSockets to Reverb and ordinary HTTP to Apache; `/apps/` signed publishing is blocked publicly and used only over loopback. This avoids holding an Apache/PHP worker for every open socket. CI runs the combined image under a512MB memory limit, tests real two-client private subscriptions and event delivery, and checks origin rejection. These checks are not a capacity benchmark.

Render terminates public TLS. Production clients use `wss` to the application's hostname/443. Only that hostname is an allowed WebSocket origin; client-triggered events are disabled. The single Reverb process is bounded to50 connections and8 channels per connection, with message-size/rate limits. No Redis, separate service, paid worker or persistent disk is required. Render's ordinary free sleep, shared resource quotas, restarts and reconnect delays still apply. No artificial uptime traffic is configured.

Set these variables in the existing service's secret environment:

| Variable | Purpose |
| --- | --- |
| `REVERB_APP_ID` | Dedicated internal app identifier |
| `REVERB_APP_KEY` | Generated public app identifier, exposed by bootstrap |
| `REVERB_APP_SECRET` | Generated server-only signing secret |
| `COWORKING_REALTIME_ENABLED=true` | Start Reverb and enable authorized live updates |

These values are generated for this self-hosted deployment; the owner does not obtain them from another service. Keep the signing secret out of Git, logs and `VITE_*` assets. Merge only these settings, preserving APP_KEY, database and email configuration. Startup fails if real-time mode is enabled without credentials. No account setup helper is needed; the old Pusher helper is removed. Any older encrypted provider configuration stays ignored and unused.

For local development, give the Laravel HTTP process and Reverb the same APP_URL/app credentials and set `REVERB_PUBLIC_PORT=8080`. Run the HTTP router on4190 and `php artisan reverb:start --host=127.0.0.1 --port=8080`. In production, omit REVERB_PUBLIC_PORT so bootstrap uses the public HTTPS port.

Administrators can use **Test live updates** in a selected studio to publish a minimal space refresh signal. This endpoint is session/CSRF-protected and limited to three requests/minute. It creates no reservation, account, email or persistent test record; acceptance is not itself proof that a browser received it. `scripts/check_reverb.py` verifies two real authenticated socket subscriptions and receipt of that signal. Its CI mode uses isolated synthetic credentials; live mode reads existing owner credentials only from private environment input and signs out afterward. Never print credentials or turn this into a generic event-publishing endpoint.

References: [Laravel Reverb](https://laravel.com/docs/12.x/reverb), [Render WebSockets](https://render.com/docs/websocket), [Render Free limits](https://render.com/docs/free).
