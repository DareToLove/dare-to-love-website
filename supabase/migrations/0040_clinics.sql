-- Clinics that run alongside a session night.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0040_clinics.sql --dry-run` first.
--
-- From Lillian's list of 2026-08-30: Coach Neil takes a clinic in gym C while
-- ordinary play carries on in the main gym. It needs **two sign-up lists**:
-- players registered for the season at that location come free, and everybody
-- else pays the drop-in price of $11.30. Both lists sit under the night, the
-- way the WhatsApp message carries them today.
--
-- ## Why a clinic is not a session date
--
-- A session date is the night itself: it has the roster, the capacity, the
-- RSVPs and the money. A clinic is a second, smaller thing happening in the
-- same building at the same time, with its own coach, its own cap and its own
-- list. Bolting it onto the night's row would put clinic sign-ups into every
-- capacity sum and roster the club prints for the main gym.
--
-- ## Why the fee is on the row
--
-- $11.30 is today's answer, not a law. Storing it per clinic means a free
-- taster, a $20 specialist session or a price change costs an edit rather than
-- a deploy - and the two lists keep working, because "free" is decided by who
-- the player is, not by the number.
--
-- Apply this BEFORE deploying the clinic pages.

CREATE TABLE IF NOT EXISTS dtl_clinics (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  sessionDateId INT NOT NULL,
  title         VARCHAR(160) NOT NULL,
  -- The coach taking it, when the club has them on file. Free text name lives
  -- on dtl_coaches already, so this points there rather than repeating it.
  coachId       INT NULL,
  description   TEXT NULL,
  -- Where in the building. "Gym C" is the whole answer most of the time.
  room          VARCHAR(120) NOT NULL DEFAULT '',
  -- Null means "the same time as the night".
  startTime     TIME NULL,
  endTime       TIME NULL,
  -- Null means no cap. A clinic with no cap is normal for a free taster.
  capacity      INT NULL,
  -- What a player who is not registered for the season here pays, in cents.
  feeCents      INT NOT NULL DEFAULT 1130,
  cancelledAt   DATETIME NULL,
  createdAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_clinics_date FOREIGN KEY (sessionDateId)
    REFERENCES dtl_session_dates(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_clinics_coach FOREIGN KEY (coachId)
    REFERENCES dtl_coaches(id) ON DELETE SET NULL,
  INDEX idx_dtl_clinics_date (sessionDateId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One person on one clinic's list.
--
-- `registrationId` is set when the sign-up was matched to a season booking at
-- that location, which is what makes it free. It is nullable because the other
-- list is exactly the people who have no such booking, and a paid sign-up is a
-- real sign-up with nothing to point at.
--
-- The unique key on (clinic, email) is the double-click guard: a player who
-- submits the form twice belongs on the list once.
CREATE TABLE IF NOT EXISTS dtl_clinic_signups (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  clinicId       INT NOT NULL,
  registrationId INT NULL,
  firstName      VARCHAR(80) NOT NULL DEFAULT '',
  lastName       VARCHAR(80) NOT NULL DEFAULT '',
  email          VARCHAR(255) NOT NULL,
  phone          VARCHAR(40) NOT NULL DEFAULT '',
  -- Copied from the decision at sign-up time rather than recomputed later: a
  -- player who signed up free stays free even if their season booking is later
  -- cancelled, because the club already told them they were in.
  isFree         TINYINT(1) NOT NULL DEFAULT 0,
  amountCents    INT NOT NULL DEFAULT 0,
  -- Paid at the door, like a drop-in night. 'reserved' is somebody expected.
  status         ENUM('reserved','paid','cancelled') NOT NULL DEFAULT 'reserved',
  createdAt      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_clinic_signups_clinic FOREIGN KEY (clinicId)
    REFERENCES dtl_clinics(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_clinic_signups_reg FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE SET NULL,
  UNIQUE KEY uq_dtl_clinic_signups_email (clinicId, email),
  INDEX idx_dtl_clinic_signups_clinic (clinicId, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
