# Coworking

A React, TypeScript and Tailwind frontend with a Laravel coworking backend for discovering spaces in Addis Ababa, reserving desks and meeting rooms, and managing a studio’s resources and opening hours. Built on the original LatentLabs1943 application, with a complete member and manager interface.

## Run locally

Requires PHP 8.4+, Composer 2, and the PDO SQLite, mbstring, intl, fileinfo and OpenSSL extensions. Node.js 22+ is required to build the React frontend. No external API keys are required. PostgreSQL is also supported.

```sh
composer install
cp .env.example .env
php artisan key:generate
# Create an empty database/database.sqlite file before migrating.
php artisan migrate --seed
cd frontend
npm ci
npm run build
cd ..
composer dev
```

Open http://127.0.0.1:4190. On PowerShell use `Copy-Item` and `New-Item -ItemType File database/database.sqlite` for the file setup. The checked-in development router works on Windows and Linux. To use hot reload, keep Laravel running and run `npm run dev` inside `frontend/`, then open http://127.0.0.1:5173/spa/. Vite proxies API and session requests to Laravel on port 4190. Production serves the compiled frontend and Laravel on one origin.

The local-only demo seeder creates two fictional spaces, four desks, four meeting rooms, shared amenities/equipment, and these test accounts:

| Role | Email | Password |
| --- | --- | --- |
| Member | member@example.test | Coworking-demo-2026 |
| Space manager | manager@example.test | Coworking-demo-2026 |
| Administrator | admin@example.test | Coworking-demo-2026 |

DemoSeeder refuses to run outside local/testing. Re-running it retains existing records and passwords; use a fresh disposable database for a completely clean demo. Never use demo accounts on a public deployment.

## What works

- A consent-based [space guide and reviewed listing drafts](docs/ai-guide.md) at `/guide`. The guide returns original published source cards selected by AI; operators review/edit/copy drafts without automatic publishing. Reference cards work without an AI key. Live inference requires a dedicated billing-disabled Gemini Free project and explicit activation; secrets never enter the frontend.

- Search by space/neighborhood, desk/room and capacity; inspect opening hours and facilities.
- Cookie session registration/sign-in/sign-out, throttled login, CSRF protection and password reset screens. No browser bearer tokens are stored. Live delivery requires verified HTTPS email configuration; local mail is logged while delivery is disabled.
- Availability by date, accessible start-time buttons, duration selection, server quotes, confirmation, private reservation history and cancellation.
- Assigned managers edit space details and split opening windows, add/edit desks and rooms, set rates/capacity/equipment and take resources out of service. They can inspect and cancel future reservations in their own spaces.
- Free MIT FullCalendar7.2 provides month/week/day resource availability on the reservations page and booking dialog. Available, booked, maintenance and elapsed intervals are distinct; green half-hour starts open an authoritative full-duration quote. Calendar code loads only when needed. Assigned managers schedule private maintenance windows; existing reservation conflicts are rejected rather than cancelled.
- Optional desk day/month passes use configured fixed ETB rates and reserve the complete period. The monthly period runs from the chosen date to the day before the corresponding date next month, clamped at month end; access remains limited to opening windows. Passes do not renew automatically.
- Administrators create accounts and change roles after confirming their current password. Self-demotion is blocked, and assigned spaces must be reassigned before a manager becomes a member.
- Opt-in Brevo HTTPS email supports password recovery and labeled booking confirmation/cancellation messages. A transactional outbox retains failed deliveries for explicit retries without undoing bookings. See [email setup](docs/email.md).
- Administrators create spaces, assign existing managers, and maintain shared amenities/equipment. Operators provision accounts with `php artisan coworking:create-user email@example.com --role=admin --name="Your name"`; passwords are entered through hidden prompts. Public registration always creates a member.

Opt-in self-hosted Laravel Reverb/Echo updates refresh calendars, quotes, reservation history and studio views after committed changes, with private channel authorization and reconnect/manual recovery. No external socket-provider account is required. See [real-time setup and limitations](docs/realtime.md).

Local reservation payments use opt-in Telebirr reference verification through Links.et, with server-owned ETB amounts/receivers, consent, strict receipt checks and atomic duplicate protection. Options stay unavailable until configured. Booking confirmation remains separate from payment status, and cancellation requires manual refund review. See [payment setup, scope and limitations](docs/payments.md).

Studio Plus adds monthly software access for space operators, with scoped summaries and CSV export. Local plans use manually renewed Telebirr invoices; Global uses a sandbox-only Polar monthly product, signed callbacks, current-state checks and a customer portal. Separate USD reservation prices are supported by a gated one-time adapter. Production Polar payments are not supported. The global paths are fixture-tested and await secure sandbox activation; see [subscription setup and limitations](docs/subscriptions.md). Local reservation options are already deployed/configured, without a real receipt lookup or transfer in the release checks.

## Booking rules

Hourly bookings retain the rules below; optional desk passes reserve a full day or one month as described in [the operations specification](docs/remaining-features.md).

All input and UI times are Africa/Addis_Ababa (UTC+3); database timestamps are UTC. Choose a future same-day reservation, in 30-minute increments, up to eight hours and 90 days ahead. The entire interval must fit one opening window. Closed days, lunch breaks, inactive spaces, unavailable assets and occupied intervals cannot be booked. Adjacent reservations are permitted.

Prices are hourly ETB rates calculated in integer cents, rounded half-up once on the total. Submitted amounts/status/user IDs are ignored. Reservations are confirmed immediately without collecting online payment; payment is arranged directly with the space. There is no payment provider integration.

Creating a reservation locks the member row (idempotency) and resource row (availability) inside a database transaction before re-reading state. Cancellation and resource status edits use the same resource write lock. SQLite uses a no-op UPDATE rather than FOR UPDATE so the lock is effective there too. A per-member UUID request key prevents duplicate submissions; replaying a cancelled booking returns its cancelled record and does not recreate it.

Only pending/confirmed bookings block time. Future reservations may be cancelled by their member, assigned manager or an administrator. Cancelling preserves the record and releases the interval. Manager changes to hours/rates/status affect new bookings; existing reservations are retained and need explicit cancellation if affected.

## Data relationships

```mermaid
erDiagram
    USER ||--o{ SPACE : manages
    SPACE ||--o{ DESK : contains
    SPACE ||--o{ MEETING_ROOM : contains
    SPACE }o--o{ AMENITY : offers
    MEETING_ROOM }o--o{ EQUIPMENT : includes
    USER ||--o{ BOOKING : makes
    DESK ||--o{ BOOKING : reserves
    MEETING_ROOM ||--o{ BOOKING : reserves
```

Bookings retain the existing Eloquent polymorphic bookable relationship. API responses use explicit presenters to avoid exposing member details, internal IDs or idempotency hashes. Availability never returns member identities or notes. Resource/space DELETE operations retire rather than physically delete records, preserving booking history.

## API

GET `/bootstrap` provides a private, uncacheable CSRF token, current user and public configuration; the static React shell contains no session data. Same-origin browser sessions use `/login`, `/register`, `/logout`, `/forgot-password`, `/reset-password` with web CSRF protection. The old token-issuing `/api/login` and `/api/register` routes are intentionally replaced with the session routes. Set APP_URL and SANCTUM_STATEFUL_DOMAINS to the actual origin, including the local development port.

- GET `/api/spaces?search=&type=desk|meeting_room&capacity=4&page=1`
- GET `/api/spaces/{pid}` and `/api/availability?type=desk&resource_pid={pid}&date=YYYY-MM-DD`
- POST `/api/quote` with type, resource_pid, start_datetime and end_datetime (`YYYY-MM-DDTHH:mm`, local EAT).
- GET/POST `/api/bookings`, GET `/api/bookings/{pid}`, POST `/api/bookings/{pid}/cancel`. Creation also requires a UUID request_key; notes are optional.
- GET `/api/bookings?space_pid={pid}` for manager history. CRUD `/api/spaces`, `/api/desks`, `/api/meeting-rooms`, `/api/amenities`, `/api/equipment` enforce server authorization.

Collections are paginated (spaces 12, reservations/resources 20). Managers only see assigned inactive spaces. Resource moves between spaces are rejected. Amenity/equipment arrays replace their pivot assignments, including empty arrays.

## Verification

```sh
cd frontend
npm run build
npm test
cd ..
php artisan test --compact
python scripts/check_concurrency.py
composer audit --locked
```

The concurrency script creates and removes an isolated temporary SQLite database and races independent PHP processes as different members. It never uses your application database. CI checks the application on SQLite and PostgreSQL, runs the concurrency exercise, audits dependencies, runs typed React interaction tests, compiles Tailwind and Vite, and builds and exercises the multi-stage deployment image.

For browser checks, run the server and open `/_responsive` in local/testing. Its same-origin iframe provides measured 390px and 1440px viewports. The route is unavailable in production. Verify member sign-in, quote/confirmation/history/cancellation, manager hours/resources, and keyboard dialog controls.

## Deploy without paid services

The Docker image builds React/Tailwind with Node 22, then runs PHP 8.4 and Apache with the public/ document root. It supports a persistent external PostgreSQL database. Do not use local SQLite on ephemeral hosting: it would lose reservations on restart. See [deployment instructions](docs/deployment.md).

The upgrade migration is additive and gives existing space owners the space_manager role. Back up an existing database before `php artisan migrate --force`; do not run migrate:fresh on real data. Existing pivot duplicates must be resolved before the migration adds unique pair constraints. The React migration requires no database schema changes and preserves existing records.

## Scope

This release implements discovery, transactional reservations, studio management and the operations features in [the supplied discussion](https://chatgpt.com/share/6b0fe084-c438-83ea-a881-c4812755e7b9) and the owner's follow-up requests. The live catalog remains a clearly labeled portfolio demonstration. Live email requires a verified sender and privately configured API key. Memberships, recurring bookings, rescheduling, online payments and multiple timezones are separate product extensions.

Private completed-visit feedback and optional, quote-checked AI sentiment: see [feedback and calendar behavior](docs/calendar-feedback.md).

Read [the operational review and recovery runbook](docs/operational-review.md) before relying on this demo for business use. `/ready` checks database access; the public operations workflow is manual, not a scheduled uptime service.
