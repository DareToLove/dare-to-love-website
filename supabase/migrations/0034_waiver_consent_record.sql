-- Record when a registrant actually accepted the waiver and media consent.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0034_waiver_consent_record.sql --dry-run` first.
--
-- Until now the acceptance was never stored. `waiverAccepted` exists only on
-- the input type: registration-validate.ts refuses a registration without it
-- and then the value is dropped on the floor - the INSERT in
-- lib/queries/registrations.ts never carried a waiver column, because there was
-- none to carry it to. So the club has a mandatory consent it cannot produce
-- for anybody.
--
-- That matters most where the acceptance never happened at all. The CSV
-- importer passed `waiverAccepted: true` for every imported row, which is what
-- validation needed to hear, but those people paid by e-transfer off-platform
-- and never saw a waiver. Lillian's instruction on 2026-08-29: they still have
-- to be sent the terms, conditions, waiver, liability and media consent, and
-- media consent is not optional - nobody plays without it.
--
-- Backfill: rows whose paymentMethod is stripe or etransfer came through the
-- public registration form, where the box is a real checkbox the person had to
-- tick, so their createdAt is a truthful acceptance time. Rows whose
-- paymentMethod is `manual` - the importer and admin phone entry both land
-- there - are left NULL, meaning "no acceptance on file". A free or fully
-- discounted booking is also forced to `manual` by insertRegistration, so a
-- handful of genuine form registrations will be marked as missing. That is the
-- safe direction to be wrong in: it asks someone to consent twice rather than
-- claiming a consent that was never given.

ALTER TABLE dtl_registrations
  ADD COLUMN waiverAcceptedAt TIMESTAMP NULL DEFAULT NULL;

UPDATE dtl_registrations
   SET waiverAcceptedAt = createdAt
 WHERE waiverAcceptedAt IS NULL
   AND paymentMethod IN ('stripe', 'etransfer');

-- The admin registrations list filters on this to find who still owes a
-- consent, so it is worth an index once the roster grows past a few hundred.
CREATE INDEX idx_dtl_reg_waiver ON dtl_registrations (waiverAcceptedAt);
