# Software plans and Polar sandbox

This milestone adds Studio Plus software billing for space operators and a sandbox-only Global/USD reservation-checkout adapter. Existing desk/month passes are reservations; Studio Plus is a separate software plan. Its features are scoped reservation summaries and CSV export. It does not assign administrator/manager roles or block existing reservations/history/basic studio operations when access expires.

Local reservation receipt verification is deployed and configured; no live receipt lookup or real transfer has been performed during this release. Polar sandbox checkout, paid callback, subscription access and the owned customer portal are externally verified. Renewal, cancellation and refund lifecycles remain fixture-tested. Never describe mock acceptance as a successful external payment.

## Pricing and periods

- Local software plan:900ETB for one calendar month, manually renewed with a new verified Telebirr receipt. Renewal extends from an unexpired paid end, or from verification time after expiry. A retry cannot grant another month. This cannot automatically debit a wallet.
- Global software plan:9USD/month in Polar sandbox, with trials/discount codes disabled. Only test card details are allowed; no production API origin exists in the adapter. The customer portal handles subscription cancellation. Access ends on expiry, delinquency, immediate cancellation or refund review; cancellation at period end preserves the paid period.
- Global reservation demonstration prices are separate server-owned rates:desk1USD/hour,5USD/day,60USD/month; meeting room3USD/hour, prorated to the booked minutes and rounded upward to a cent. These are fictional demonstration prices, not an ETB exchange rate. The reservation's existing ETB quote remains unchanged. An invoice locks its chosen method/currency to prevent parallel Local/Global payments.

Configure actual business pricing and operations before using real money. This application is currently a fictional portfolio demo.

## Server boundary

`PolarSandbox` calls only `https://sandbox-api.polar.sh/v1/`, pinned to `Polar-Version:2026-10`. A server-controlled product must belong to the configured organization and have the expected one-time/monthly shape. Ad-hoc fixed prices come only from the saved invoice. Customer linkage uses the user's opaque public ID; the server does not send their email/name. The hosted checkout collects its own details after the user's explicit action. API errors and signing credentials are not exposed.

A database checkout claim prevents duplicate POSTs. A timeout/unknown result requires reconciliation rather than a blind second checkout. Only an exact HTTPS `sandbox.polar.sh` checkout destination is offered. No access is granted by a browser success URL, the user's assertions, a `confirmed` checkout state, or an unsigned callback. An invoice cancelled during checkout creation retains its provider identity for review and does not expose an actionable checkout link.

The public `/api/billing/webhooks/polar` boundary verifies the raw body, a fresh Standard Webhooks HMAC secret, the five-minute delivery window and API version2026-10. It stores unique event IDs and body hashes only after atomic settlement. Duplicate payloads are acknowledged; changing the body under an accepted event ID is rejected. Unknown event types do not grant access. Provider API state is read again so an old delivery name does not restore a now-cancelled/delinquent subscription.

Invoices require the expected owner, organization, product, USD amount, paid state and zero discount. A paid invoice is required before subscription access; an `active` event by itself cannot grant the initial period or extend into a new unpaid period. Refund review remains sticky until a newer paid invoice is verified. Renewal invoices are separate history records. Every Polar subscription identity has its own lifecycle, so late refunds/cancellation from a previous subscription do not revoke a newer one. Paid invoices whose reservation was cancelled or already started go to review. No automatic refund, inventory release or wallet debit is performed.

Provider reads use bounded timeouts and happen outside database write locks. Failures return retryable errors without recording successful delivery. This Free deployment uses no extra paid worker. A sleeping service can delay callbacks; inspect/redeliver failed events from the sandbox dashboard. This is not durable offline replay or a capacity/availability guarantee. Refreshing billing reads recorded state; it does not secretly charge or create a second checkout.

## Access and data

Only the authenticated account can create/read its invoices or obtain its own portal link. Purchasing a plan requires a manager/admin role. Report endpoints independently enforce current role, paid access and assigned-space scope. CSV export is limited to1,000 recent reservations, excludes member names/email/notes and neutralizes spreadsheet-formula prefixes. ETB and USD amounts remain separate; quoted amounts are explicitly not revenue. A demoted user can retain their own financial history and portal access without receiving report permissions.

## Secure sandbox setup after checks

1. Create an account and organization at [sandbox.polar.sh](https://sandbox.polar.sh), separate from production. No real card, paid trial or payout onboarding is needed for this sandbox implementation.
2. Create a monthly software product named Studio Plus,9USD/month. No trial, metered/seat add-ons or discounts. The adapter also sends its explicit fixed price and validates the product/organization.
3. Create a dedicated organization access token with only `products:read`, `checkouts:write`, `orders:read`, `subscriptions:read`, and `customer_sessions:write`. No product-write, refund-write, organization-admin or production permission is required.
4. Under Settings → Webhooks, create a Raw-format endpoint for `https://latentlabs-coworking.onrender.com/api/billing/webhooks/polar`, API version2026-10, with a fresh Standard Webhooks secret. Subscribe to `order.paid`, `order.refunded`, `subscription.created`, `subscription.updated`, `subscription.active`, `subscription.canceled`, `subscription.uncanceled`, `subscription.cycled`, `subscription.revoked`, `subscription.past_due`, `subscription.paused`, `subscription.resumed`. Avoid generating test checkouts until the application is configured and the endpoint is enabled.
5. Run `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File scripts/configure-polar.ps1`. Enter token/secret only in hidden prompts and provide the sandbox organization/product UUIDs. The ignored `.coworking-polar.xml` uses Windows current-user encryption. Reply `Polar sandbox configured`; never paste a key, private receipt or webhook secret into chat.

### Upload without exposing decrypted credentials

The desktop connector cannot consume a Windows-encrypted file directly. Keep decrypted credentials out of tool output. For this existing deployment, `scripts/upload-polar-settings.ps1` sends the four saved values directly from the local process to Render's HTTPS API; it never prints them or saves a Render key.

1. Create a temporary key in [Render Account Settings](https://dashboard.render.com/u/settings?add-api-key), named `coworking-polar-upload`, restricted to **Basliel Amsalu's Workspace** (`tea-csprf8i3esus73albt20`). Clear all permissions, then grant only **Services: Read** and **Environment variables and secret files: Write**. No deploy, database, environment-read or workspace-administration permission is needed. [Render documents these separate permissions](https://render.com/docs/api-keys).
2. Run `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File scripts/upload-polar-settings.ps1`. Enter the temporary Render key only in its hidden prompt. The helper rechecks the sandbox product, exact service/workspace/branch and Free plan before writing. It updates only the four Polar settings, one key at a time; it never replaces the environment, sets the reservation approval flag, enables billing or requests a deployment.
3. After `settings_uploaded:true`, revoke that temporary Render key and reply `Polar settings uploaded`. Codex can then enable the saved settings through the existing connector, follow its single deployment and verify the actual sandbox flow. On a partial upload, activation stays disabled; fix the reported status and rerun the helper. Never paste keys or error response bodies into chat.

This upload helper is deliberately fixed to service `srv-dc7v7krm8hqs73dnlpc0` in the confirmed workspace. It is not a generic deployment script for forks. It makes no payment, checkout, subscription, reservation or email request. Credential and API responses are suppressed; only sanitized completion/status output is emitted.

Runtime settings are `COWORKING_POLAR_ENABLED`, `POLAR_SANDBOX_ACCESS_TOKEN`, `POLAR_SANDBOX_WEBHOOK_SECRET`, `POLAR_SANDBOX_ORGANIZATION_ID`, `POLAR_SANDBOX_SUBSCRIPTION_PRODUCT_ID`, and optionally `POLAR_SANDBOX_RESERVATION_PRODUCT_ID`. Merge these into the existing Render environment, preserving all other secrets. API keys must not enter frontend bundles or Git. A fresh encrypted database snapshot is required before additive migrations; earlier snapshots do not include new billing history.

## Reservation eligibility

Direct Polar reservation checkout remains disabled by `POLAR_RESERVATIONS_APPROVED=false` until eligibility is confirmed for coworking rentals. The owner requested this adapter; Polar has not specifically approved or rejected the project. Software subscriptions and sandbox success do not establish rental eligibility. Do not disguise reservation charges as software. The helper deliberately does not set the approval flag. The mocked one-time adapter is tested, but it must not be advertised as activated while this gate is unresolved.

Sources: [Polar sandbox](https://polar.sh/docs/integrate/sandbox), [delivery verification](https://polar.sh/docs/integrate/webhooks/delivery), [API version2026-10 specification](https://polar.sh/docs/openapi/2026-10.openapi.json), [acceptable-use policy](https://polar.sh/legal/acceptable-use-policy). API documentation was checked December16,2026.

## Hosted activation checks — December 16, 2026

The owner uploaded the encrypted sandbox settings directly to Render. Polar software checkout is enabled on the existing Free service, runtime source `08d6c7f`, deployment `dep-dch7lkgu01pc7389lgl0`. Direct reservation eligibility stays disabled. Database, Local receipt settings, Brevo email and Reverb settings were preserved.

Release checks matched the exact frontend assets, 900 ETB / 9 USD plan prices and Local reservation options. Before payment, one owned software invoice created a hosted Polar sandbox checkout while access stayed locked. A correctly signed unsupported test event returned 202 without writing billing records; invalid and stale signatures returned 403, and the wrong API version returned 400.

The owner completed that checkout with test details. The first paid callback exposed a valid provider edge case: a new subscription can have `modified_at:null`. The handler now uses the validated authoritative `created_at` in that case, retaining the timestamp, ownership, price and paid-invoice checks. Regression tests cover settlement/replay and invalid or future fallback dates. Exact-source CI49788928444 passes 117 backend tests /581 assertions on SQLite/PostgreSQL,36 React tests, independent writers, audits and the combined running Docker/Reverb image.

Redelivery of the existing paid event activated the same invoice without another checkout. Final read-only checks confirm one paid software invoice, one active subscription, matching invoice/plan period ends, unlocked reports and a valid two-row CSV response. The actual owned customer portal shows the paid9USD/month plan renewing January16,2027. Duplicate handling is covered by automated tests; an additional external duplicate replay was not performed.

Renewal, cancellation and refund lifecycle checks remain fixture-tested. No real money moved, and no second checkout, reservation or application email was created during verification. Secrets remain in the encrypted local setup and Render; no decrypted credential output is needed. This fictional demo remains on Free infrastructure with sleep/restart limitations.
