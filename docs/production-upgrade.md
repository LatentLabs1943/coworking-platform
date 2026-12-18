# Production-oriented experience upgrade

Requested December 11, 2026: retain React, TypeScript, Tailwind and the violet/lime identity while adding a public entry page, a separate administrator dashboard, calendar-led availability/booking, real-time updates, Polar payments, and AI assistance. This remains a fictional portfolio demonstration until real business details and operational requirements are supplied.

## Milestone 1: calendar and navigation

- `/` is a public landing page with workspace entry, sign-in, booking explanations and FAQs. No invented customers, usage counters or testimonials.
- `/spaces`, `/reservations`, `/studio` and `/admin` are directly reloadable React views, with browser-history navigation. `/dashboard` remains compatible with the old discovery entry.
- `/admin` has an administrator workspace with overview, spaces/reservations, people/roles and email delivery. People and delivery tools render as pages. The public shell contains no private data; Laravel APIs enforce authorization on every operation. Members do not load administrator data.
- The reservations page and booking dialog use free MIT FullCalendar7.2 with selectable month, week and day views with available starts, reservations, maintenance and closed periods. Calendar selection updates the booking intent. Full-duration quotes and reservation transactions remain authoritative. Manual refresh is available; this milestone does not claim real-time delivery.
- Confirmed reservation and pass screens/history provide Google Calendar and Outlook compose links and browser-generated `.ics` downloads. The owner selected these integrations instead of two-way sync. Opening a provider link shares its event fields; nothing is sent automatically. Notes, email addresses, authentication data and prices are excluded.
- Events convert explicit EAT timestamps to UTC, retain stable reservation UIDs, escape iCalendar text and fold UTF-8 lines at 75 octets. Pass copies explain opening-hour restrictions. Cancelled bookings do not offer new exports. Copies already imported must be updated or deleted manually.

Design brief: a generous, editorial public landing page with original floor-plan artwork; a quiet ink sidebar and full-page operational tools; a styled interactive calendar with contained week scrolling on phones. Keep typography, palette and reduced-motion support consistent with the existing product.

## Integration status and remaining work

1. Real-time availability and operational updates use self-hosted Laravel Reverb and Echo, replacing the initially prepared hosted-Pusher adapter. No external account is needed. Configuration, privacy and actual transport checks are described in [the real-time guide](realtime.md).
2. Local Telebirr receipt configuration and Studio Plus software billing are implemented. A Polar USD sandbox purchase/callback/access/portal flow is verified; direct reservation checkout remains disabled pending rental eligibility. ETB and USD demonstration prices are separate, never an assumed exchange-rate conversion. See [payment scope](payments.md) and [subscriptions](subscriptions.md). No real charge or card is authorized.
3. A source-card space/help guide and human-reviewed operator listing drafts are implemented at `/guide`, with explicit consent, public-only bounded context and transactional Free limits. Dedicated Google Free setup and two actual inference requests are verified; see [the AI guide](ai-guide.md) for the limits of that check. Model output cannot grant privileges, change reservations, determine prices, confirm payments or publish a listing. Existing keys for other projects are not automatically reusable. Opt-in completed-visit feedback and quote-checked sentiment analysis are implemented with separate member permission and a deliberate analyze action. See [calendar and feedback](calendar-feedback.md).
4. The operational review adds database readiness, response/log privacy, UI failure recovery, structural accessibility checks, a disposable PostgreSQL restore drill and an on-demand public probe. See [findings and remaining owner actions](operational-review.md). Existing CI already checks SQLite/PostgreSQL, transaction races, React, Docker/Apache and dependency audits. The Reverb milestone adds an Nginx front proxy so WebSocket connections do not occupy Apache/PHP request workers; Apache continues to serve Laravel.

Each complex-project milestone is checked and committed before the owner's continuation checkpoint. Do not describe this demonstration as a commercially production-ready service while integrations and real business operations remain unfinished.

Calendar format reference: [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545).
