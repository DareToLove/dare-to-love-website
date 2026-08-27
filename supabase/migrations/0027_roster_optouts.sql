-- Letting a member keep their name off the player-facing "who's coming" list.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0027_roster_optouts.sql --dry-run` first.
--
-- Its own table rather than a column on dtl_registrations, for two reasons.
-- The choice belongs to the person, not to one booking: a member who does not
-- want to be listed does not want to be listed on any night, including the ones
-- they book next season. And dtl_registrations is read across the boundary by
-- PKLball+ - adding a column there means telling them about it, for a flag that
-- is none of their business.
--
-- A row means "do not show me". No row is the default, and the default is to be
-- listed, which is what the club asked for. Opting back in deletes the row, so
-- nothing accumulates a history of somebody's preference changing.
--
-- Keyed on email, the club's only member key. That means the choice covers the
-- whole household booking on one address - a parent who opts out also keeps
-- their child off the list. That is the right way round: the alternative is a
-- parent unable to hide a child's name.
--
-- Apply this BEFORE deploying, as always. Code that lands first leaves the
-- session page and the account page querying a table that is not there.

CREATE TABLE IF NOT EXISTS dtl_roster_optouts (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  -- Lowercased and trimmed by the application before it gets here.
  email     VARCHAR(320) NOT NULL UNIQUE,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
