# Local and global payments

The owner requested both software subscriptions and reservation payments, with a Local/Global choice: Local uses Telebirr receipt verification in ETB; Global uses Polar sandbox in USD. This first payment milestone implements local reservation payment records and the payment chooser. Subscription entitlements, USD prices and Polar checkout/webhooks are subsequent work. No live integration or real money is claimed by this implementation.

## Local reservation flow

Only a reservation's owner can open its payment details. The server creates one order for a future confirmed reservation, snapshots its stored ETB amount and the configured receiver number/name, and reuses it on retry. Members cannot submit prices or replace the receiver. Booking confirmation/availability remains separate from payment status; this milestone does not add unpaid holds, expiry or payment-required admission. The UI states that distinction.

After explicit consent the owner submits an 8–14-character alphanumeric transaction number. The backend sends it only to `https://links.et/api/verify`, with the expected receiver and exact amount. No screenshot/OCR, arbitrary URL, public proxy, frontend API key, webhook callback URL or client-paid flag is accepted. Each attempt uses a short-wait idempotency key scoped to order/reference/one-minute try; queued results remain unpaid and can be retried. No HTTP/database lock spans the upstream request.

Acceptance requires a successful Telebirr HTML result, a Completed transaction, the requested canonical reference, matching account and name checks, the exact amount in both the expectation comparison and the settled Birr field, a complete normalized receiver-name match, at least four visible receiver digits, and a parseable EAT timestamp. A receipt must be within24 hours, not more than two minutes in the future, and not more than five minutes before order creation. Ambiguous/masked-away details fail closed for studio review. Full receipt data, sender identity, raw provider errors and API credentials are not stored or returned. Receipt lookup is evidence of a transfer; it does not independently prove that a person possessing a reference owns that payment. Payers must protect references; a real business needs a reconciliation/dispute process.

Links.et itself caches the complete receipt published by the wallet, including payer details, and may retain cached receipts even after deleting the Links.et account. The consent form links to its privacy policy and explains this before submission. This application's decision not to store the full receipt does not remove the provider's copy. No live lookup of a private receipt has occurred during implementation.

The payment update re-acquires the same resource write lock used by booking cancellation, rechecks the booking's state/start time, and atomically records the accepted reference. A global unique reference constraint prevents one transaction paying two orders, even after cancellation. Identical paid retries skip the provider. The provider's cached/history flag is not used as the durable duplicate guard. Cancellation retains the paid record and displays refund review; no automatic refund or bank reconciliation is implemented.

Verification has separate per-minute request throttles, three upstream attempts per member/day and a conservative180-attempt monthly application allowance. Free plan enforcement at Links.et remains the final cap; other apps sharing the account also consume its allowance. Keep a dedicated Free account/key with no paid plan or opt-in overages. At the documentation check on December16,2026, Free includes200 new receipts/month and requires no card. No live key has been used here.

## Setup after application checks

Create a dedicated Links.et Free account and verification API key. No bank access, Telebirr wallet PIN, payment-initiation credential, OCR key or administrative provider permission is required. Use `scripts/configure-payments.ps1` in Windows PowerShell5.1. It hides the API key, collects the receiving number/name that would be shown to payers, and encrypts the configuration for the current Windows account in an ignored file. Do not paste credentials or private receipt data into chat. Configuration does not authorize a real transfer. Keep the portfolio demo clearly labeled and disabled until an explicitly authorized verification setup is ready.

Runtime keys: `LINKS_ET_API_KEY`, `TELEBIRR_RECEIVER_NUMBER`, `TELEBIRR_RECEIVER_NAME`, `COWORKING_TELEBIRR_ENABLED=true`. Merge only these into the existing host; preserve application/database/email/Reverb secrets. Never enable a paid tier, add a card or switch provider silently. No setup has changed the current deployment.

## Global USD and subscriptions

The chooser explicitly says Polar checkout is unavailable until implemented and verified. USD will use separately configured server prices, not a silent reinterpretation of ETB values or an invented exchange rate. Polar sandbox and software subscription billing are in scope. Its acceptable-use policy supports software/SaaS but restricts physical products, human services and marketplace payments; it does not explicitly classify coworking rentals in the reviewed text. Direct reservation checkout needs provider eligibility confirmation before activation. No specific rejection has been received. Do not mislabel rent as software or claim that sandbox success establishes production eligibility.

Future Polar work must validate signed webhooks, persist unique event receipts, handle duplicate/out-of-order/revoked/refunded events and grant entitlements only from verified server events. A checkout success URL cannot mark an order paid. Local subscriptions will use explicit paid periods/manual renewal; receipt verification cannot automatically debit a Telebirr wallet. Subscription expiry must preserve reservation history and administrator recovery.

Design: keep violet/lime cards, use a compact two-choice payment dialog, make receiver/amount prominent, ask consent beside the reference field, show pending/unavailable/paid states in plain language and preserve native dialog focus behavior. No fake processor badges, invented success, real card forms or unconfigured receiving numbers.

Sources: [Links.et API](https://links.et/docs/verify), [integration flows](https://links.et/docs/integration-flows), [pricing](https://links.et/pricing), [Polar acceptable use](https://polar.sh/legal/acceptable-use-policy), [Polar sandbox](https://polar.sh/docs/integrate/sandbox).
