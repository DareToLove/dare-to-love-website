-- Renaming the columns 0039 created with the wrong names.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0044_events_column_names.sql --dry-run` first.
--
-- The first version of 0039_events.sql created dtl_events with snake_case
-- column names while every query in src/lib/queries/club-events.ts, and the
-- read PKLball+ makes through its bridge, uses camelCase like the rest of this
-- schema. 0039 was corrected on 2026-09-01, but a database that had already run
-- the first version has a table that is present and unusable: /admin/events and
-- /events both fail with ER_BAD_FIELD_ERROR, which a production build reports
-- only as "An error occurred in the Server Components render".
--
-- Renaming rather than dropping and recreating, because any events staff have
-- already typed in are worth keeping and a DROP would take them silently.
--
-- This file is only for a database that ran the first 0039. On one that ran the
-- corrected file the columns are already right and each statement below fails
-- with ER_BAD_FIELD_ERROR on the old name, which is the safe direction: nothing
-- is changed. Check first with `npm run check:tables`.

ALTER TABLE dtl_events RENAME COLUMN event_date    TO eventDate;
ALTER TABLE dtl_events RENAME COLUMN start_time    TO startTime;
ALTER TABLE dtl_events RENAME COLUMN end_time      TO endTime;
ALTER TABLE dtl_events RENAME COLUMN location_name TO locationName;
ALTER TABLE dtl_events RENAME COLUMN price_cents   TO priceCents;
ALTER TABLE dtl_events RENAME COLUMN signup_url    TO signupUrl;
ALTER TABLE dtl_events RENAME COLUMN cancelled_at  TO cancelledAt;
ALTER TABLE dtl_events RENAME COLUMN created_at    TO createdAt;
ALTER TABLE dtl_events RENAME COLUMN updated_at    TO updatedAt;
