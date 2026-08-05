-- PKLball+ rewards landing on the DTL side: bonus drop-in nights and free
-- Dink & Dash entries. See docs/handoff/pklballplus-referral-program.md.

-- A Dink & Dash entry is not a night of open play, so a code has to say which
-- it is. Existing rows are ordinary drop-in codes.
ALTER TABLE dtl_dropin_codes
  ADD COLUMN kind ENUM('dropin','dink_and_dash') NOT NULL DEFAULT 'dropin';

-- One row per reward PKLball+ has told us about. `sourceId` is their
-- idempotency key: the grant endpoint is a money-minting endpoint on a retrying
-- webhook, so a redelivery must find the row it already wrote and hand back the
-- same code rather than issuing a second one.
CREATE TABLE IF NOT EXISTS dtl_reward_grants (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  sourceId  VARCHAR(120) NOT NULL UNIQUE,
  reward    ENUM('season_bonus','winter_bonus','referral_dropin','referral_tournament') NOT NULL,
  email     VARCHAR(320) NOT NULL,
  codeId    INT NOT NULL,
  -- The referred addresses, JSON-encoded, so a disputed referral reward can be
  -- audited without asking PKLball+ to look it up.
  referrals TEXT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dtl_reward_email (email),
  CONSTRAINT fk_dtl_reward_code FOREIGN KEY (codeId) REFERENCES dtl_dropin_codes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
