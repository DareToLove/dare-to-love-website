-- The events the club runs, in one place instead of four.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0039_events.sql --dry-run` first.
--
-- From Lillian's list of 2026-08-30: Glow in the Dark New Year's Eve, Cardiac
-- Crash, Money Balls, Dink & Dash. They are advertised on WhatsApp, on the
-- season poster and by word of mouth, and the site has nowhere to put them -
-- so a player who hears "Money Balls in November" has no page to look at.
--
-- ## Why these are not sessions
--
-- A session is a weekly booking with a season, a capacity, a price list and a
-- roster. An event is one night with a name and a date, sometimes free,
-- sometimes ticketed elsewhere, and sometimes attached to a night that already
-- exists (Dink & Dash runs on ordinary session dates and is already in the
-- schedule data). Modelling one as the other would put every event into the
-- capacity and revenue maths that session nights own.
--
-- ## Shared with PKLball+
--
-- PKLball+ reads this table through its DARE to LOVE bridge and shows the same
-- rows on the club's page there (F16). It is the same data either way, so an
-- event is written once. PKLball+ never writes here.
--
-- Apply this BEFORE deploying the events page.

CREATE TABLE IF NOT EXISTS dtl_events (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  -- Short slug used in the URL, e.g. 'glow-in-the-dark'.
  slug          VARCHAR(80) NOT NULL UNIQUE,
  title         VARCHAR(160) NOT NULL,
  -- One line for the card, and the long copy for the event's own page.
  summary       VARCHAR(300) NOT NULL DEFAULT '',
  description   TEXT NULL,
  -- YYYY-MM-DD. Toronto dates throughout, like every other date in this app.
  event_date    DATE NOT NULL,
  start_time    TIME NULL,
  end_time      TIME NULL,
  -- Free text rather than a location id: some events are at a restaurant, a
  -- bowling alley or on a boat, and inventing a venue row for each would put
  -- places nobody plays at into the court finder.
  location_name VARCHAR(200) NOT NULL DEFAULT '',
  address       VARCHAR(300) NOT NULL DEFAULT '',
  -- 0 for a free event. Cents, never a float.
  price_cents   INT NOT NULL DEFAULT 0,
  -- Where to sign up, when it is not this site. Blank means "contact the club".
  signup_url    VARCHAR(500) NOT NULL DEFAULT '',
  -- Draft events are staff-only; a player sees published ones.
  published     TINYINT(1) NOT NULL DEFAULT 0,
  cancelled_at  DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dtl_events_date (event_date, published)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
