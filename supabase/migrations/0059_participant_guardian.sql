-- The parent's name on a youth registration (Mary, 2026-10-16: basketball
-- forms need "Player information" and "Parent's information", and staff need
-- the parent on the member's account).
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0059_participant_guardian.sql --dry-run` first.
--
-- On dtl_participant_details rather than dtl_registrations, for the reason 0018
-- gives: PKLball+ reads dtl_registrations, and a child's parent is not theirs to
-- read. The parent's email and phone are the registration's own email and
-- phone, so only the name needs a home. NULL means the player gave their own
-- contact details, or the booking is not on a youth court.
ALTER TABLE dtl_participant_details
  ADD COLUMN guardianName VARCHAR(240) NULL AFTER emergencyRelationship;
