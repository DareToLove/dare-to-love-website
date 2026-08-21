-- Security events: who signed in, who failed, who took the member list home.
--
-- The club holds names, phone numbers, home cities and dates of birth for
-- children. If a staff password is ever guessed or shared, the first question is
-- "what did they reach, and when" - and until this table existed the honest
-- answer was that nobody could tell, because the only trace was a console line
-- on a serverless instance that no longer exists.
--
-- What goes in: authentication outcomes, password changes, throttled bursts, and
-- every export of member data. What stays out: ordinary reads. A log of every
-- page an admin opened would be noise nobody reviews, and reviewing it is the
-- entire point.
--
-- The rows name people, so they expire. One year is long enough to investigate
-- something noticed late and short enough that the log does not quietly become
-- another permanent copy of the member list; the daily cron does the deleting.

CREATE TABLE IF NOT EXISTS dtl_security_events (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Dotted, from a fixed union in src/lib/queries/security-events.ts rather than
  -- free text, so the log can be grouped and filtered years after it was written.
  event       VARCHAR(64) NOT NULL,
  -- Whoever the request claimed to be. Present on a failed sign-in too - the
  -- address someone is guessing at is the most useful column in the table - and
  -- null where the actor is anonymous.
  actorEmail  VARCHAR(254) NULL,
  actorUserId CHAR(36) NULL,
  -- 45 chars covers IPv6, including a v4-mapped one.
  ip          VARCHAR(45) NULL,
  userAgent   VARCHAR(255) NULL,
  -- Short, human-readable context: which filter an export ran with, which role a
  -- sign-in was refused for. Never credentials, never a whole request body.
  detail      VARCHAR(500) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- The two questions actually asked of this table: "what happened lately" and
-- "what has this address or account been doing".
CREATE INDEX idx_dtl_sec_events_at ON dtl_security_events (at);
CREATE INDEX idx_dtl_sec_events_actor ON dtl_security_events (actorEmail, at);
CREATE INDEX idx_dtl_sec_events_event ON dtl_security_events (event, at);
