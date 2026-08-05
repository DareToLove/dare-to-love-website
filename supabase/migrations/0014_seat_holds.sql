-- Seat holds: a short, first-come claim on a spot while someone fills the form.
--
-- Capacity used to be settled only at the very end, in insertRegistration. That
-- never oversold a night, but it failed people at the worst possible moment -
-- after the whole form, sometimes after Stripe. A hold moves the decision to the
-- moment a player commits to a night, and gives them ten minutes of quiet to
-- finish. The ten minutes are as much a limit as a promise: without an expiry,
-- a handful of open tabs could keep a whole session off the market for free.

CREATE TABLE IF NOT EXISTS dtl_seat_holds (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  -- Random per booking attempt, kept in an httpOnly cookie. One token covers
  -- every date in one attempt, so releasing or converting is a single delete.
  token         CHAR(32) NOT NULL,
  sessionId     INT NOT NULL,
  -- The night being held. Season and session packages hold the next upcoming
  -- date, which is the same representative date their capacity check uses.
  sessionDateId INT NOT NULL,
  -- UTC. Past this instant the row still exists but counts for nothing; a
  -- sweeper deletes it later. Expiry is never extended - see the note above.
  expiresAt     DATETIME NOT NULL,
  createdAt     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Re-picking the same night with the same token refreshes nothing and
  -- duplicates nothing.
  UNIQUE KEY uq_dtl_hold_token_date (token, sessionDateId),
  CONSTRAINT fk_dtl_hold_session FOREIGN KEY (sessionId) REFERENCES dtl_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_hold_date    FOREIGN KEY (sessionDateId) REFERENCES dtl_session_dates(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Every capacity read filters live holds by date; the sweeper scans by expiry.
CREATE INDEX idx_dtl_holds_date_expiry ON dtl_seat_holds (sessionDateId, expiresAt);
CREATE INDEX idx_dtl_holds_expiry ON dtl_seat_holds (expiresAt);
