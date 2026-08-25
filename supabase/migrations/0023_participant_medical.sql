-- Allergies and medical notes, asked at registration from 2026-08-24.
--
-- Requested by the club on 2026-08-24, after a player had a heart attack at a
-- session: staff want to know before the night starts, not while waiting for an
-- ambulance. It lands here rather than on dtl_registrations for the reason
-- 0018_participant_details.sql gives - PKLball+ reads every dtl_* table, and it
-- was granted the roster, not a player's health.
--
-- Two columns rather than three. The club asked for "medical history" and
-- allergies; medications belong with conditions in one answer, because at the
-- moment either is needed somebody is reading both off the same screen. The
-- audience skews 50+ and the club's own worry is registration friction, so this
-- is one optional question and one optional list, not a medical form.
--
-- Both NULL and no backfill: an empty answer and "nothing to declare" are
-- different, and only the player can tell them apart. Admin views must show
-- "Not on file" rather than implying a player declared nothing.
--
-- Handle with care. This is health information about identifiable people, which
-- carries obligations beyond the rest of this database - it is shown to staff
-- on the roster and nowhere else, it is never emailed, and it must never be
-- added to any export the partner site can read.
--
-- Runs against the shared PKLball+ Aiven MySQL database (`defaultdb`).

ALTER TABLE `dtl_participant_details`
  ADD COLUMN `allergies` VARCHAR(500) NULL AFTER `emergencyRelationship`,
  ADD COLUMN `medicalNotes` TEXT NULL AFTER `allergies`;
