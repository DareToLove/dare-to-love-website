-- The details a player gives once, so a form never asks for them twice.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0035_player_profiles.sql --dry-run` first.
--
-- Until now the registration form filled itself only from a booking already
-- taken here (src/lib/player-prefill.ts). That leaves the first booking fully
-- typed, and a member who signs up before booking anything gets nothing at all.
-- This table is the answer to both: the details are collected once, right after
-- the account is created, and they seed the form the very first time it opens.
--
-- Its own table rather than columns on dtl_registrations, for the reason 0027
-- gives: the answers belong to the person, not to one booking, and
-- dtl_registrations is read across the boundary by PKLball+.
--
-- Keyed on email, the club's only member key, exactly like dtl_roster_optouts.
-- One household on one address therefore shares one saved profile; that is the
-- right way round, because the household picker on the registration form still
-- chooses the person, and a past booking still outranks this row for anyone who
-- has one. This is a floor, not an override.
--
-- ** No allergies or medical notes columns, ever. ** Health is asked fresh at
-- every booking and never shown back - see the note at the top of
-- src/lib/player-prefill.ts. src/lib/player-prefill.test.ts fails if that rule
-- is broken, and adding a health column here is the same mistake in SQL.
--
-- Apply this BEFORE deploying, as always. Code that lands first leaves the
-- account page querying a table that is not there.

CREATE TABLE IF NOT EXISTS dtl_player_profiles (
  id                      INT AUTO_INCREMENT PRIMARY KEY,
  -- Lowercased and trimmed by the application before it gets here.
  email                   VARCHAR(320) NOT NULL UNIQUE,
  firstName               VARCHAR(120) NOT NULL DEFAULT '',
  lastName                VARCHAR(120) NOT NULL DEFAULT '',
  phone                   VARCHAR(40)  NOT NULL DEFAULT '',
  dob                     DATE NULL,
  skillLevel              VARCHAR(40)  NOT NULL DEFAULT '',
  city                    VARCHAR(120) NOT NULL DEFAULT '',
  emergencyName           VARCHAR(120) NOT NULL DEFAULT '',
  emergencyPhone          VARCHAR(40)  NOT NULL DEFAULT '',
  emergencyRelationship   VARCHAR(60)  NOT NULL DEFAULT '',
  createdAt               TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt               TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
