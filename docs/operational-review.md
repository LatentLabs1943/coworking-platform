# Operational review — December 18, 2026

Scope: the fictional, card-free portfolio demonstration. This review does not certify a commercial business or authorize a real payment, live receipt lookup, email campaign, extra model call, production restore or load test.

## Changes and evidence

| Area | Result / verification |
| --- | --- |
| Availability | `/up` remains application liveness. New `/ready` executes a database query, returns only ready/unavailable with200/503, never exposes a host, credential, stack or record, and is no-store. Database-failure fixture verifies503. |
| Response privacy | Laravel responses deny framing, use origin-only referrers (`strict-origin`), disable camera/microphone/location, and use nosniff. API responses use private/no-store. Referrers omit reset tokens, paths and queries and are suppressed on HTTPS downgrades. Retaining the origin lets Sanctum recognize first-party browser GET sessions, which do not send an Origin header. The earlier `no-referrer` policy caused authenticated API reads to fail and has been corrected. |
| Logs | Nginx access logs retain method/status/size/duration only. Apache's duplicate full-URL access log is disabled. Production application exception reporting logs the exception class, not its message, SQL bindings, submitted comment or reset URL. Development exceptions retain normal debugging. Proxy critical/error diagnostics and provider/edge logs remain separately controlled: do not treat this as a guarantee of zero personal data in every log. |
| UI recovery | A failed calendar render/chunk import gets a labelled recovery screen while date/time fields remain usable. App-level failures show a generic reload action without exposing exception details. Reload is deliberate and clears unsaved inputs; no write request is automatically retried. |
| Accessibility | Native labelled dialogs/controls, semantic landing headings, keyboard focus restoration and reduced-motion styling retained. Added structural axe checks for landing and feedback consent/dialog; color contrast is disabled in jsdom because it has no layout engine. Existing measured390px calendar/browser checks remain their own evidence. This is not a WCAG certification or full screen-reader audit. |
| Recovery | CI now seeds only its disposable PostgreSQL database with synthetic users, resources, a booking and feedback; creates a real custom-format pg_dump in memory; restores into a second disposable database; compares all rows and sequence values; verifies a new sequence-backed insert; then drops only the drill database. No production URL or data is accepted by the drill. |
| Monitoring | `scripts/check_public_operations.py` checks readiness, secure/HttpOnly session metadata, no-store, guest denial and sensitive-file/server-publish denial. No login, payment, email or model call. Manual GitHub Actions workflow is on-demand only, so it does not repeatedly wake the Free service. Normal session metadata can be written by Laravel while serving GETs. |
| Existing integrations | Existing ownership/scoping, transaction races, CSRF, fixed provider endpoints, no automatic retries, receipt uniqueness, webhook validation and shared AI quotas remain covered by the regression suite. No settings or existing paid sandbox access should be replaced during release. |

Read-only Render snapshot after the calendar release: no server-failure/hardware-failure/quota-exhaustion events returned in the queried window; memory samples up to114262020bytes, about109MiB, against a512MiB limit. These few samples do not establish uptime, peak load, latency or capacity.

## Operator runbook

1. Check `/up` and `/ready` and the most recent Render deploy/event. A cold start may take time on Free. Do not repeatedly restart or deploy a database outage. A failed dependency check should return503; inspect Neon status/quotas privately.
2. Render's existing Free service now tracks `main` and uses HTTP Health Check Path `/ready`, configured after the endpoint was verified live on December 18, 2026. Check the actual service settings after any infrastructure change; do not assume a new service inherits this setting.
3. Run the on-demand public probe locally (`python scripts/check_public_operations.py`) or manually dispatch its GitHub workflow once it is on the default branch. It is not a running alert service. Keep the existing provider deployment notifications; no new recipient, paid monitor or keep-alive schedule is configured by this review.
4. For a failed release, retain the old live instance if possible. A code rollback does **not** undo migrations, invoices, webhooks or messages. The current changes add no schema migration. Reconcile active deploys before triggering another; this service has historically required manual public-Git deployment despite a generic autoDeploy flag. Never bypass an automatic approval rejection.
5. If Brevo/Links.et/Polar/Gemini is unavailable, preserve the reservation/feedback and use the existing honest failure state. Retry only through the intended explicit UI/operator path; inspect paid status before creating another invoice. Never infer payment from a return URL, overwrite a receipt, grant direct-rental eligibility or auto-publish a draft.
6. After a leaked credential, disable the affected integration using its explicit flag, rotate/revoke at the provider, and upload through its hidden-input helper. Revoke old keys after the new setting is verified. Never print, paste, log or commit a secret. Preserve APP_KEY and its old values securely if rotating encryption keys; changing it can invalidate encrypted data/sessions.

## Backup and restore boundaries

Existing operator snapshots are encrypted for the owner's Windows account and have passed encryption/decryption round trips. The most recent pre-calendar snapshot contains24tables; it predates the new feedback table. These are useful historical JSON/schema snapshots, **not** pg_dump archives, and must not be represented as having passed the new pg_restore drill.

For a portable PostgreSQL backup, use an official pg_dump client compatible with the server and the dedicated database role. Supply credentials through a private operator environment or password prompt, never command arguments/history. Prefer `pg_dump --format=custom --no-owner --no-acl`, encrypt the resulting archive locally before storing it outside the checkout, and retain the encryption key separately. This review does not create an unencrypted production dump or upload database contents. Account-bound DPAPI files require the original Windows account/profile and an independent secure APP_KEY copy; losing both can prevent recovery.

Before a real recovery, create an empty dedicated **free** destination, verify its identity and quota privately, decrypt locally and restore with `pg_restore --exit-on-error --no-owner --no-acl`. Check schema version, row counts/digests, sequences, roles, bookings, feedback, billing and quotas, with email/realtime/AI/payments disabled. Do not replay external receipts/webhooks or send notifications from a restored copy. Confirm the destination and backup before any destructive restore. Re-enable only after owner acceptance; retain the previous database for controlled rollback. No production restoration, switch-over, automatic backup schedule or off-machine encrypted retention has been performed here.

## Remaining before real business use

- Replace fictional spaces, rates and contact details; define business policies and a real data-retention/deletion process.
- Resolve direct Polar rental eligibility before enabling reservation checkout. Software subscriptions remain sandbox. No real Telebirr reference/transfer is available for an end-to-end Links.et check. Sentiment remains verified with fixtures; do not claim a quality benchmark.
- Establish an owner-approved off-machine backup/retention and restore routine. Confirm the current Neon recovery window in its dashboard instead of assuming a plan entitlement.
- Validate real-client proxy trust/rate limiting against the actual Render ingress chain before multi-user business traffic. The current conservative trust configuration may combine visitors into shared IP buckets; do not blindly trust caller-supplied X-Forwarded-For or all private networks to fix this.
- Perform real-device/keyboard/screen-reader/contrast checks, privacy/legal review and authorized capacity testing. Free hosting sleeps/restarts and quotas have no production availability guarantee. No paid option is silently substituted.

References checked: [Laravel health route](https://laravel.com/php/docs/12.x/deployment), [Render health checks](https://render.com/docs/health-checks), [Render Free limits](https://render.com/docs/free), [proxy trust caveat](https://render.com/articles/how-to-proxy-analytics-through-your-own-domain), [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html), [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html).
