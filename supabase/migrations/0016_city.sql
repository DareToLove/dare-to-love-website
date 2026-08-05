-- Numbered 0016 rather than 0013: 0013_reward_grants.sql already had that
-- number, and two files sharing one makes "which have I run?" ambiguous.
-- This one was applied on 2026-08-04, before 0014.

-- The registration form asks which city someone plays out of, in place of the
-- postal code it used to ask for. A postal code bought neighbourhood-level
-- reporting at the cost of a field people are reluctant to fill in; the club
-- decided the trade was not worth it.

ALTER TABLE dtl_registrations
  -- Free text, not a foreign key to a places table: the picker only suggests,
  -- and someone from a hamlet nobody listed still has to be able to answer.
  ADD COLUMN city VARCHAR(80) NOT NULL DEFAULT '';

-- The area breakdown on the reports page groups on this.
CREATE INDEX idx_dtl_regs_city ON dtl_registrations (city);

-- postalCode is deliberately left in place. Nothing writes to it from here on,
-- but the rows collected before this change still carry one, and dropping the
-- column would throw that away for no gain.
