# Scoped real-time updates

Implementation uses Laravel broadcasting, the official Pusher PHP/JavaScript SDKs and Laravel Echo. **Live provider activation is pending a dedicated account/app configuration.** Without it, booking and studio operations continue normally, focus/return-to-tab refresh works, and manual calendar/reservation refresh remains available. There is no fake “Live” badge.

## Behavior and privacy

- Booking creation/cancellation, maintenance, resource changes and space changes publish invalidations after database commit. Rolled-back transactions and idempotent booking/cancellation replays publish nothing.
- `private-availability.{space_pid}` is available to signed-in viewers of that space; inactive spaces require manager/admin access. `private-studio.{space_pid}` requires current assigned-manager/admin access. `private-reservations.{user_pid}` is owner-only. Authorization uses the same-origin session, CSRF protection, validated names/socket IDs and throttling.
- Socket payloads contain only `resource_pid` and resource `type` (both null for space-wide changes). No member names, emails, notes, maintenance reasons, references, prices or booking intervals are broadcast. Previously authorized sockets may continue receiving these minimal invalidations after a role change; every subsequent data fetch rechecks current API permissions. This transport never grants permission to fetch data.
- Browsers use one shared Echo connection per signed-in app instance, reference-count shared channels, debounce bursts, refresh on successful subscription/reconnection and on returning to a visible tab, and disconnect on sign-out. Booking calendars, authoritative full-stay quotes, pass quotes, personal reservation history and selected-studio views refresh from the API. Stale pass-quote revisions cannot be submitted while refreshing. Current form intent is retained for revalidation.
- A provider error cannot roll back a booking or maintenance change. Publishing is bounded by a two-second connection/three-second total timeout and logged without SDK response bodies. These are best-effort invalidations, not durable notifications: there is no event outbox, offline replay or guaranteed delivery. Reconnection/focus/manual refresh repairs missed signals. No queue worker or paid background service is used.
- Public discovery filters are refreshed through their existing navigation/search flow. There is no global broadcast of the catalog or private operations data.

## Free setup

Use [Pusher Channels Sandbox](https://pusher.com/channels/pricing/) only: currently 200,000 messages/day and 100 concurrent connections. [Quota failures reject messages/connections](https://docs.bird.com/pusher/channels/channels/limits/what-happens-when-i-hit-my-channels-plan-limits). Do not upgrade, add a payment card or start a paid trial. If signup requires payment, stop and report it. Message usage includes fan-out; this application does not try to bypass limits.

Create a dedicated Channels app named `coworking-platform`, preferably cluster `eu` for the existing Frankfurt app. Enable TLS and keep client events disabled. Use only its App Keys credentials; no account-management API key or broader organization access is required.

Required server variables:

| Name | Purpose | Exposure |
| --- | --- | --- |
| `PUSHER_APP_ID` | Identify the dedicated app for publishing | Server only |
| `PUSHER_APP_KEY` | Browser app identifier and authorization key prefix | Public bootstrap |
| `PUSHER_APP_SECRET` | Server event signing and private-channel signatures | Server secret only |
| `PUSHER_APP_CLUSTER` | Dedicated app cluster | Public bootstrap |
| `COWORKING_REALTIME_ENABLED` | Explicit activation flag | Server boolean |

The key/cluster come from runtime bootstrap, so no provider secret is ever compiled into `VITE_*` assets. Keep all credentials out of chat and Git. Configure them with the hidden-input helper:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "C:\Users\Hp\Desktop\AI_Projects\random_forest\coworking-platform\scripts\configure-realtime.ps1"
```

It saves `.coworking-realtime.xml` encrypted for the current Windows account; Git and Docker exclude it. After the owner confirms configuration, use these dedicated values to merge the five variables into the existing Render service, preserving database/email/app settings. Verify the account is still on Sandbox without a payment method. Do not claim end-to-end delivery until two authorized browser sessions have actually received an update. Prefer a synthetic diagnostic invalidation, which creates no reservation and sends no email, for the first live transport check. Persistent test bookings need a separately scoped test workflow if necessary.

References: [Laravel broadcasting](https://laravel.com/docs/12.x/broadcasting), [Pusher private channels](https://pusher.com/docs/channels/using_channels/private-channels/).
