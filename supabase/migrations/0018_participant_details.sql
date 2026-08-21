-- Emergency contact for every registration, collected by the public form from
-- 2026-08-19 onward.
--
-- Why its own table rather than three more columns on dtl_registrations, which
-- is how dob, heardAbout and city were added:
--
--   The PKLball+ handoff contract (docs/handoff/pklballplus-integration.md) says
--   the partner site reads every dtl_* table. It needs the roster - who is
--   playing, on which night, paid or not. It does not need the phone number of a
--   player's next of kin, and a column on dtl_registrations would hand it over
--   with the rest. Keeping this separate means the read they already have stays
--   the read they were granted.
--
--   It also leaves somewhere for allergies, medications and conditions to land
--   later without a second table and a second migration. The club chose not to
--   collect those yet; the table is named for what it will hold, not only for
--   what it holds today.
--
-- One row per registration, hence the UNIQUE key rather than a plain index: a
-- registration has exactly one emergency contact, and a second row would leave
-- the roster picking arbitrarily between two numbers to call.
--
-- Rows written before today have no row here at all. That is expected - the
-- admin views read this with a LEFT JOIN and say "Not on file" - and it is why
-- nothing below is backfilled with a placeholder. A made-up emergency contact is
-- worse than a visibly missing one.

CREATE TABLE IF NOT EXISTS dtl_participant_details (
  id                    INT AUTO_INCREMENT PRIMARY KEY,
  registrationId        INT NOT NULL,
  emergencyName         VARCHAR(240) NOT NULL,
  emergencyPhone        VARCHAR(40)  NOT NULL,
  -- Free text, not an enum: "granddaughter", "neighbour" and "wife" all have to
  -- fit, and the club will meet a relationship no list anticipated.
  emergencyRelationship VARCHAR(80)  NOT NULL,
  createdAt             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_pd_registration (registrationId),
  CONSTRAINT fk_dtl_pd_registration FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
