-- A night can be full without being cancelled.
--
-- Until now `dtl_session_dates.status` was only 'available' or 'cancelled', so
-- the only way to close a court was to cancel it - which tells players the game
-- is off, emails them a cancellation, and drops the night from the roster. Staff
-- needed the other thing: the game is on, it is just not taking bookings.
--
-- Session-level `dtl_sessions.status = 'full'` already existed but closes every
-- date at once and has no admin control at all. This is the per-night version.
--
-- 'full' means: still playing, still rostered, still needs a coach, not sellable.
-- Every existing reader treats anything other than 'available' as unbookable, so
-- the new value is safe the moment it lands; the places that must keep counting
-- a full night as a night that happens are updated in the same change.
--
-- Runs against the shared PKLball+ Aiven MySQL database (`defaultdb`).

ALTER TABLE `dtl_session_dates`
  MODIFY COLUMN `status` ENUM('available','cancelled','full') NOT NULL DEFAULT 'available';
