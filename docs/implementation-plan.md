# Coworking platform completion

Source: the owner's shared discussion of September 11, 2025 and the existing Laravel 12 application.

## Product scope

- Members discover active spaces and their desks/meeting rooms, inspect amenities/equipment and dated availability, receive an hourly quote, book and cancel their own reservations.
- Space managers operate only their assigned spaces: opening hours, inventory, rates, maintenance status and reservation oversight. Administrators can manage all spaces and the shared amenity/equipment catalog.
- Opening hours support multiple daily windows. All booking input/output uses Africa/Addis_Ababa (EAT); storage is UTC. Reservations are half-hour aligned, same-day, at most eight hours and up to 90 days ahead.
- Pricing is computed on the server in integer cents from the asset's hourly rate. Display currency is ETB. Reservations are confirmed without online collection; no payment credentials or paid services are needed.
- Availability and booking creation share the same rules. Transactional resource locking prevents concurrent double bookings. Cancellation releases availability and preserves history.
- An accessible responsive member/manager interface runs from Laravel, without a separate frontend service.

## Completion checks

Migrations and deterministic, non-production demo seeders; member/manager/admin authorization; split opening windows; adjacent and overlapping reservations; maintenance; exact pricing; idempotent retries; ownership/privacy; cancellation; browser flows at desktop and phone sizes; repeatable setup and CI.

Existing database records must survive additive migrations. Never run migrate:fresh against an existing deployment. No destructive deployment or invented employer/project claims.
