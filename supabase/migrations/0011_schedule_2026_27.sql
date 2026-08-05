-- 2026/27 season schedule.
--
-- The master schedule carries facts the booking model had nowhere to put: the
-- skill band a night is pitched at, how many gyms and courts the venue opens,
-- whether a session is closed to new players, and which nights are Dink & Dash
-- tournament nights. All additive - no existing column changes meaning.

ALTER TABLE dtl_sessions
  -- Free text, not an enum: the club writes these as ranges ("2.0-3.5+"),
  -- open invitations ("All", "Open"), and floors ("3.5+").
  ADD COLUMN skillLevel VARCHAR(60) NOT NULL DEFAULT '',
  -- "Gyms ABC; 6-9 crts" - court count varies week to week with what the school
  -- releases, so it is displayed rather than counted against.
  ADD COLUMN courtNotes VARCHAR(255) NOT NULL DEFAULT '',
  -- 'full' still shows the session and its schedule but refuses new
  -- registrations; 'training' marks the coached Training Ground night, which is
  -- listed apart from open play.
  ADD COLUMN status ENUM('open','full','training') NOT NULL DEFAULT 'open';

ALTER TABLE dtl_session_dates
  ADD COLUMN isDinkAndDash TINYINT(1) NOT NULL DEFAULT 0;

-- The date pickers and the public calendar both filter to upcoming Dink & Dash
-- nights across every session, so the flag leads the index.
CREATE INDEX idx_dtl_dates_dink ON dtl_session_dates (isDinkAndDash, playDate);
