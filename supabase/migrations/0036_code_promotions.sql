-- Promotions that hand a buyer codes to give away.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0036_code_promotions.sql --dry-run` first.
--
-- From Lillian's plan of 2026-08-31: "100 bundlers registered x 5 promo codes
-- each = 500 promo codes being given out", and "5 free promo drop in to give to
-- bundlers to give to new players only expires Sept 30, 2026."
--
-- Issuing 500 codes by hand is the thing this replaces. A promotion says what a
-- purchase earns; the codes are minted the moment that purchase is paid, and
-- the buyer finds them on their account page ready to hand out.
--
-- ## Why a promotion table rather than a setting
--
-- The numbers in it are business decisions that change per campaign - how many
-- codes, worth how many nights, expiring when. Lillian asked to be able to set
-- those herself, so they live in a row she can edit, not in a deploy.
--
-- ## What is deliberately NOT here
--
-- `issuedToEmail` on the minted code stays NULL. On a birthday code that column
-- means "only this address may redeem it" (see src/lib/dropin-code.ts), and
-- these codes are the opposite: the buyer is meant to give them away. Ownership
-- is recorded in dtl_promo_grants instead, so the account page can show a
-- bundler their codes without any of them becoming unusable by the friend they
-- were handed to.
--
-- Apply this BEFORE deploying. Code that lands first leaves the account page and
-- the paid-registration path querying tables that are not there.

CREATE TABLE IF NOT EXISTS dtl_code_promotions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  -- Shown to staff, and written onto every code it mints as the note.
  name           VARCHAR(120) NOT NULL,
  -- Which kind of purchase earns the codes. 'season' is the bundle.
  triggerKind    ENUM('season','session','dropin') NOT NULL DEFAULT 'season',
  -- How many codes one qualifying purchase earns.
  codesPerBuyer  INT NOT NULL DEFAULT 5,
  -- What each minted code is worth, and how many times it can be used.
  freeNights     INT NOT NULL DEFAULT 1,
  usesPerCode    INT NOT NULL DEFAULT 1,
  -- The bundler perk is for new players; see 0032. Default on, because that is
  -- what every promotion the club has described so far wants.
  newPlayersOnly TINYINT(1) NOT NULL DEFAULT 1,
  -- The date stamped on every code this mints. NULL means the codes never
  -- expire, which is a deliberate choice a blank field makes, not an accident.
  codesExpireAt  DATE NULL,
  -- When the promotion itself is running. A purchase outside this window earns
  -- nothing. Both NULL means "running until switched off".
  startsAt       DATE NULL,
  endsAt         DATE NULL,
  active         TINYINT(1) NOT NULL DEFAULT 1,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_dtl_promotion_live (active, triggerKind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per code minted, tying it to the purchase that earned it and the
-- person who may hand it out.
--
-- `uq_dtl_grant_reg_promo_code` is what stops a registration earning its codes
-- twice. markRegistrationPaid() already guards on the pending -> paid
-- transition, so this should never fire; it is here because "should never" and
-- money are a bad pair, and a Stripe webhook redelivered three days later must
-- not mint a second set.
CREATE TABLE IF NOT EXISTS dtl_promo_grants (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  promotionId    INT NOT NULL,
  registrationId INT NOT NULL,
  codeId         INT NOT NULL,
  -- The buyer's address, lowercased by the application. The club's member key,
  -- and how the account page finds a bundler's codes.
  email          VARCHAR(320) NOT NULL,
  -- Which of the buyer's codes this is, 1..codesPerBuyer at the time of issue.
  seq            INT NOT NULL,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_grant_reg_promo_code (registrationId, promotionId, seq),
  KEY idx_dtl_grant_email (email),
  KEY idx_dtl_grant_code (codeId),
  CONSTRAINT fk_dtl_grant_promotion FOREIGN KEY (promotionId)
    REFERENCES dtl_code_promotions(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_grant_reg FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_grant_code FOREIGN KEY (codeId)
    REFERENCES dtl_dropin_codes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
