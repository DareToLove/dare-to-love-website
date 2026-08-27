-- Recurring club membership billed by Stripe.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0026_membership_subscriptions.sql --dry-run` first.
--
-- ── The name ────────────────────────────────────────────────────────────────
-- NOT `dtl_memberships`. That table already exists in this same database and it
-- is PKLball+'s, despite carrying our prefix: it records the free PKLball+
-- membership they grant to DTL members. Writing to it from here would corrupt
-- their entitlement ledger. This table is DTL's own paid membership and has to
-- stand apart from theirs.
--
-- ── Apply this BEFORE deploying the code that reads it ──────────────────────
-- Nothing sequences the two. A deploy that lands first leaves the account page
-- and the Stripe webhook querying a table that is not there, and a webhook that
-- 500s is one Stripe retries for three days.

CREATE TABLE IF NOT EXISTS dtl_membership_subscriptions (
  id                    INT AUTO_INCREMENT PRIMARY KEY,

  -- Lowercased and trimmed. Email is the club's only member key - there is no
  -- member table to point at - so this is what the account page looks up on.
  email                 VARCHAR(320) NOT NULL,

  stripeCustomerId      VARCHAR(120) NOT NULL,

  -- The idempotency key for the whole webhook path: Stripe sends the same
  -- subscription in several events and retries each of them, so every write is
  -- an upsert on this column and a redelivery changes nothing.
  stripeSubscriptionId  VARCHAR(120) NOT NULL UNIQUE,

  priceId               VARCHAR(120) NOT NULL,

  -- Stripe's own vocabulary (`active`, `trialing`, `past_due`, `canceled`,
  -- `unpaid`, `incomplete`, `paused`, ...), stored as text rather than an ENUM
  -- on purpose. Stripe has added statuses before; an ENUM would turn the next
  -- one into a rejected INSERT inside a webhook handler, which is the worst
  -- place in this codebase to discover a schema is out of date.
  status                VARCHAR(40) NOT NULL,

  -- The opt-out. A member who cancels keeps what they paid for until the period
  -- ends, so this is a scheduled stop rather than an immediate one, and the
  -- account page has to be able to say "ending on ..." rather than "gone".
  cancelAtPeriodEnd     TINYINT(1) NOT NULL DEFAULT 0,

  currentPeriodEnd      TIMESTAMP NULL,
  createdAt             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                          ON UPDATE CURRENT_TIMESTAMP,

  INDEX idx_dtl_membersub_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
