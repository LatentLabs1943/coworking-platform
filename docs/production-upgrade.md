# Production-oriented experience upgrade

Requested December 11, 2026: retain React, TypeScript, Tailwind and the violet/lime identity while adding a public entry page, a separate administrator dashboard, calendar-led availability/booking, real-time updates, Polar payments, and AI assistance. This remains a fictional portfolio demonstration until real business details and operational requirements are supplied.

## Milestone 1: calendar and navigation

- `/` is a public landing page with workspace entry, sign-in, booking explanations and FAQs. No invented customers, usage counters or testimonials.
- `/spaces`, `/reservations`, `/studio` and `/admin` are directly reloadable React views, with browser-history navigation. `/dashboard` remains compatible with the old discovery entry.
- `/admin` has an administrator workspace with overview, spaces/reservations, people/roles and email delivery. People and delivery tools render as pages. The public shell contains no private data; Laravel APIs enforce authorization on every operation. Members do not load administrator data.
- The booking dialog opens a seven-day calendar with available starts, reservations, maintenance and closed periods. Calendar selection updates the booking intent. Full-duration quotes and reservation transactions remain authoritative. Manual refresh is available; this milestone does not claim real-time delivery.
- Confirmed reservation and pass screens/history provide Google Calendar and Outlook compose links and browser-generated `.ics` downloads. The owner selected these integrations instead of two-way sync. Opening a provider link shares its event fields; nothing is sent automatically. Notes, email addresses, authentication data and prices are excluded.
- Events convert explicit EAT timestamps to UTC, retain stable reservation UIDs, escape iCalendar text and fold UTF-8 lines at 75 octets. Pass copies explain opening-hour restrictions. Cancelled bookings do not offer new exports. Copies already imported must be updated or deleted manually.

Design brief: a generous, editorial public landing page with original floor-plan artwork; a quiet ink sidebar and full-page operational tools; a compact tabular calendar with sticky day headings and contained horizontal scrolling on phones. Keep typography, palette and reduced-motion support consistent with the existing product.

## Following milestones (not implemented here)

1. Real-time availability and operational updates using Laravel Echo/Pusher: implementation and mock/integration tests are described in [the real-time guide](realtime.md). Dedicated Free Sandbox credentials and live transport verification are still required before claiming activation.
2. Polar sandbox checkout with server-owned product/price mapping, signed webhook verification, idempotent payment state transitions and explicit demonstration labels. Booking amounts are currently ETB; never assume Polar supports ETB or silently convert prices. Resolve supported currency and sandbox pricing before implementation. No real charges, subscriptions or card requirements are authorized.
3. Useful AI features: space/help assistant grounded in the published catalog and booking policies, administrator drafting with human review, and opt-in feedback analysis if a feedback workflow is introduced. Never let model output grant privileges, change reservations, determine prices or confirm payments. Before provider calls, specify credential names, minimum permissions, free usage and secure configuration. Existing keys for other projects are not automatically reusable.
4. Final operational review: deployment regression, privacy/accessibility checks, failure states, data backup/recovery and monitoring appropriate to the free demo. Existing CI already checks SQLite/PostgreSQL, transaction races, React, Docker/Apache and dependency audits. Keep the tested Apache image unless a measured requirement justifies Nginx; the screenshot's examples are not a reason to replace functioning infrastructure.

Each complex-project milestone is checked and committed before the owner's continuation checkpoint. Do not describe this demonstration as a commercially production-ready service while integrations and real business operations remain unfinished.

Calendar format reference: [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545).
