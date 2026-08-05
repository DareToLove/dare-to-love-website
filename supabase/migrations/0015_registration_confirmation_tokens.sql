-- Public confirmation pages previously used dtl_registrations.id directly.
-- That integer is sequential, so anyone could enumerate receipts and learn a
-- registrant's name, future venue/time, package and e-transfer reference.
--
-- The column intentionally remains nullable during rollout: the currently
-- deployed app can continue inserting rows until the token-aware release is
-- live. This migration backfills every existing row; the new app always writes
-- a token explicitly. A later cleanup migration may make it NOT NULL.

ALTER TABLE dtl_registrations
  ADD COLUMN confirmationToken CHAR(64) NULL AFTER id;

UPDATE dtl_registrations
   SET confirmationToken = LOWER(HEX(RANDOM_BYTES(32)))
 WHERE confirmationToken IS NULL;

CREATE UNIQUE INDEX uq_dtl_reg_confirmation_token
  ON dtl_registrations (confirmationToken);
