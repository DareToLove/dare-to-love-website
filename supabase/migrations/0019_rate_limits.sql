-- Rate-limit counters: one row per caller per limit per window.
--
-- Every public write on this site costs the club something real - a seat hold
-- takes a night off the market, a code check answers a yes/no question about
-- something worth money, a login attempt is a guess at the key to every member's
-- file - and until now none of them had a ceiling. This table is that ceiling.
--
-- Deliberately not a log. The row carries a hashed bucket key and a count, and
-- nothing else: the counter only ever needs to know "same caller as before", so
-- storing the address or the email would put a second copy of the member list
-- somewhere nobody thinks of as holding one. Who did what belongs in
-- dtl_security_events, which is retained and read on purpose.
--
-- Fixed windows rather than sliding: the whole check has to be one atomic
-- statement the booking path never waits behind, and an upsert on the primary
-- key is that. See src/lib/rate-limit.ts for the tradeoff that buys.

CREATE TABLE IF NOT EXISTS dtl_rate_limits (
  -- "<policy>:<sha256 of the caller, truncated>". Bounded by construction, so a
  -- 4 KB forged header cannot overflow the key.
  bucket      VARCHAR(64) NOT NULL PRIMARY KEY,
  -- UTC, written with UTC_TIMESTAMP() and only ever compared against it, so the
  -- session time zone never enters into the arithmetic.
  windowStart DATETIME NOT NULL,
  hits        INT NOT NULL DEFAULT 0,
  updatedAt   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- The daily sweep deletes rows whose window closed long ago; without this it
-- scans the whole table to find them. The table is otherwise only ever touched
-- by primary key.
CREATE INDEX idx_dtl_rate_limits_window ON dtl_rate_limits (windowStart);
