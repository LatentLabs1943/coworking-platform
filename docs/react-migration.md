# React frontend migration

Keep the current violet/lime identity, typography, original SVG floor plans, responsive layouts and native accessible dialogs. Convert every member, manager and administrator flow to typed React components in frontend/, styled with Tailwind CSS utilities and shared Tailwind component primitives. Laravel retains the existing booking engine, data, authorization and authentication endpoints.

A static Vite build is served from Laravel on the same origin. A private, uncacheable session bootstrap endpoint supplies the CSRF token, signed-in user and public UI configuration. No secret or database credential is embedded in the frontend. Login/register/logout refresh bootstrap state and rotate the client token as needed.

Parity: discovery/search/filters/pagination; space details/hours; registration/login/logout/recovery screens; EAT slots/duration/quotes/notes/confirmation; private reservation history/cancellation; assigned studios; resource rates/status/capacity/equipment; space hours/amenities/manager assignment; shared catalog CRUD; demo labels; keyboard/dialog behavior and phone/desktop layout.

No additional product features are included in this migration. Keep the original backend tests, add focused interaction/race regression tests, verify actual browser workflows, and package React in the existing Docker service.

Verification completed locally: TypeScript/Vite production build; seven React interaction tests; 34 Laravel tests (104 assertions); independent SQLite booking writer race; browser member sign-in, EAT quote, confirmation, private history and cancellation; administrator studio/settings inspection; Escape closes dialogs and restores focus; measured 390px and 1440px pages without horizontal overflow. The local synthetic booking was cancelled. PostgreSQL and deployment-image checks run in GitHub Actions.
