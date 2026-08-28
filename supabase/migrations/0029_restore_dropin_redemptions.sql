-- Repair a production schema-drift case where migration 0009 created the
-- drop-in codes table but stopped before creating its redemption ledger.
--
-- Safe on complete databases because the table creation is idempotent. Apply
-- to the shared Aiven MySQL database before deploying:
--   npm run migrate -- 0029_restore_dropin_redemptions.sql

CREATE TABLE IF NOT EXISTS dtl_dropin_code_redemptions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  codeId         INT NOT NULL,
  registrationId INT NOT NULL,
  nightsFree     INT NOT NULL,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_redemption_reg (registrationId),
  KEY idx_dtl_redemption_code (codeId),
  CONSTRAINT fk_dtl_redemption_code FOREIGN KEY (codeId)
    REFERENCES dtl_dropin_codes(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_redemption_reg FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
