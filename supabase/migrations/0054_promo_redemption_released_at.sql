-- Keep the record of which promo code a booking used after the booking is
-- cancelled.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0054_promo_redemption_released_at.sql --dry-run` first,
-- and apply it BEFORE deploying the code that reads releasedAt.
--
-- Until now cancelling a booking (by hand, by the unpaid e-transfer sweep, or
-- by a refund) DELETED its dtl_promo_redemptions row to hand the use back. So
-- a booking that was cancelled and then restored kept its discounted price but
-- lost every trace of the code: the promo showed "0 used", and staff had no way
-- to look up which code a registrant had used. Reported 2026-09-22 for
-- SDEBS-LP250-3J6A and SDEBS-LP250-84M5 after the Sept 16 sweep.
--
-- Now the use is handed back by stamping releasedAt; the row stays. A live
-- redemption is `releasedAt IS NULL`. Restoring the booking clears the stamp and
-- takes the use again.
ALTER TABLE dtl_promo_redemptions
  ADD COLUMN releasedAt TIMESTAMP NULL DEFAULT NULL;
