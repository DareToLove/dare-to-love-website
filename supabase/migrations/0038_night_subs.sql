-- Subs: the person a bundler finds to take their seat for one night.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0038_night_subs.sql --dry-run` first.
--
-- F9 part 2. The night list has printed `Kristine (sub Marco)` since the list
-- shipped, but nothing let a bundler actually appoint Marco. Decided Aug 31:
-- a sub is not a typed name. They give their own details, their own emergency
-- contact, their own health answers and their own waiver, because the coach at
-- the side of the gym is looking after the person who turned up, not the
-- person who bought the seat.
--
-- ## Why this is not a registration row
--
-- A sub takes a seat that is already sold and already counted. Writing them
-- into dtl_registrations would add a body to every capacity sum, every
-- spots-left number and every revenue report on the site, and each of those
-- would then need "except subs" bolted on - one missed spot oversells a court.
-- The seat does not change; who is standing in it does. So this table swaps the
-- occupant of an existing seat and touches no count anywhere.
--
-- ## The token is the invitation
--
-- The bundler gets a link and sends it to whoever they found - WhatsApp, text,
-- however they already do it. The row exists from the moment the link is made,
-- with the details blank; filledAt is stamped when the sub completes the form.
-- An unfilled row is an invitation nobody took up, and the seat stays blank on
-- the list, which is exactly what it means.
--
-- ## Cancelling keeps the row
--
-- cancelledAt rather than a delete: a sub who was appointed, played, and is
-- later asked about is a person the club has to be able to find. Appointing
-- again writes a new row with a new token, so an old link stops working the
-- moment the bundler changes their mind.

CREATE TABLE IF NOT EXISTS dtl_night_subs (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  -- The seat being covered: the bundler's registration.
  registrationId INT NOT NULL,
  -- The one night it covers. A sub is never for a whole season.
  sessionDateId  INT NOT NULL,
  -- 64 hex characters from newConfirmationToken(). The whole link.
  token          CHAR(64) NOT NULL UNIQUE,
  -- Blank until the sub fills the form. Same widths as dtl_registrations.
  firstName      VARCHAR(120) NOT NULL DEFAULT '',
  lastName       VARCHAR(120) NOT NULL DEFAULT '',
  email          VARCHAR(320) NOT NULL DEFAULT '',
  phone          VARCHAR(40) NOT NULL DEFAULT '',
  dob            DATE NULL,
  -- Asked because the coach's roster sorts courts by it; a blank cell there is
  -- a player nobody can place.
  skillLevel     VARCHAR(120) NOT NULL DEFAULT '',
  emergencyName         VARCHAR(160) NOT NULL DEFAULT '',
  emergencyPhone        VARCHAR(40) NOT NULL DEFAULT '',
  emergencyRelationship VARCHAR(80) NOT NULL DEFAULT '',
  -- Health, same limits as 0023_participant_medical.sql. Staff and coaches
  -- only; never shown back to the player and never carried into a profile.
  allergies      VARCHAR(500) NULL,
  medicalNotes   TEXT NULL,
  -- Stamped when the sub accepted the waiver, which is the same submit that
  -- fills the row. Kept separate anyway: a consent has its own date.
  waiverAcceptedAt TIMESTAMP NULL DEFAULT NULL,
  filledAt       TIMESTAMP NULL DEFAULT NULL,
  cancelledAt    TIMESTAMP NULL DEFAULT NULL,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dtl_sub_night (sessionDateId, cancelledAt),
  KEY idx_dtl_sub_seat (registrationId, sessionDateId),
  CONSTRAINT fk_dtl_sub_registration FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_sub_date FOREIGN KEY (sessionDateId)
    REFERENCES dtl_session_dates(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
