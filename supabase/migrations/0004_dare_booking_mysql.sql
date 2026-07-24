-- Dare To Love booking model, hosted in the shared PKLball+ Aiven MySQL
-- database (`defaultdb`). MySQL port of supabase/migrations/0001-0003 (Postgres).
--
-- SAFETY: CREATE-only. Every statement creates a `dtl_`-prefixed table. It must
-- never ALTER, DROP, or write to any existing PKLball+ table. Run once, in an
-- Aiven SQL console. Re-running is safe (IF NOT EXISTS).
--
-- Conventions match PKLball+: int auto_increment PKs, camelCase columns, enums,
-- InnoDB/utf8mb4. Dare's app reads these back aliased to its own snake_case shape.

CREATE TABLE IF NOT EXISTS dtl_programs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  slug        VARCHAR(190) NOT NULL UNIQUE,
  name        VARCHAR(255) NOT NULL,
  description VARCHAR(2000) NOT NULL DEFAULT '',
  active      TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_locations (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(255) NOT NULL,
  address         VARCHAR(500) NOT NULL,
  city            VARCHAR(120) NOT NULL,
  lat             DOUBLE NULL,
  lng             DOUBLE NULL,
  entryNotes      VARCHAR(1000) NOT NULL DEFAULT '',
  gymNotes        VARCHAR(1000) NOT NULL DEFAULT '',
  defaultCapacity INT NOT NULL DEFAULT 30,
  photoUrl        TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_sessions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  programId   INT NOT NULL,
  locationId  INT NOT NULL,
  weekday     TINYINT NOT NULL,
  startTime   TIME NOT NULL,
  endTime     TIME NOT NULL,
  seasonStart DATE NOT NULL,
  seasonEnd   DATE NOT NULL,
  capacity    INT NULL,
  active      TINYINT(1) NOT NULL DEFAULT 1,
  INDEX idx_dtl_sessions_program (programId),
  CONSTRAINT fk_dtl_sessions_program  FOREIGN KEY (programId)  REFERENCES dtl_programs(id),
  CONSTRAINT fk_dtl_sessions_location FOREIGN KEY (locationId) REFERENCES dtl_locations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_price_options (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  sessionId   INT NOT NULL,
  kind        ENUM('season','session','dropin') NOT NULL,
  label       VARCHAR(255) NOT NULL,
  amountCents INT NOT NULL,
  windowStart DATE NULL,
  windowEnd   DATE NULL,
  saleStart   DATE NULL,
  saleEnd     DATE NULL,
  CONSTRAINT fk_dtl_price_session FOREIGN KEY (sessionId) REFERENCES dtl_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_session_dates (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  sessionId INT NOT NULL,
  playDate  DATE NOT NULL,
  status    ENUM('available','cancelled') NOT NULL DEFAULT 'available',
  UNIQUE KEY uq_dtl_session_date (sessionId, playDate),
  INDEX idx_dtl_dates_session (sessionId, playDate),
  CONSTRAINT fk_dtl_dates_session FOREIGN KEY (sessionId) REFERENCES dtl_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_registrations (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  sessionId        INT NOT NULL,
  priceOptionId    INT NOT NULL,
  firstName        VARCHAR(120) NOT NULL,
  lastName         VARCHAR(120) NOT NULL,
  email            VARCHAR(320) NOT NULL,
  phone            VARCHAR(40) NOT NULL,
  ageBracket       ENUM('under18','18-49','50-64','65plus') NOT NULL,
  skillLevel       VARCHAR(120) NOT NULL,
  amountCents      INT NOT NULL,
  paymentMethod    ENUM('stripe','etransfer','manual') NOT NULL,
  status           ENUM('pending_payment','paid','cancelled') NOT NULL DEFAULT 'pending_payment',
  stripeCheckoutId VARCHAR(255) NULL,
  etransferRef     VARCHAR(32) NULL UNIQUE,
  createdAt        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dtl_reg_session (sessionId, status),
  CONSTRAINT fk_dtl_reg_session FOREIGN KEY (sessionId)     REFERENCES dtl_sessions(id),
  CONSTRAINT fk_dtl_reg_price   FOREIGN KEY (priceOptionId) REFERENCES dtl_price_options(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_registration_dates (
  registrationId INT NOT NULL,
  sessionDateId  INT NOT NULL,
  PRIMARY KEY (registrationId, sessionDateId),
  INDEX idx_dtl_regdate_date (sessionDateId),
  CONSTRAINT fk_dtl_regdate_reg  FOREIGN KEY (registrationId) REFERENCES dtl_registrations(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_regdate_date FOREIGN KEY (sessionDateId)  REFERENCES dtl_session_dates(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_coaches (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(200) NOT NULL,
  email VARCHAR(320) NOT NULL DEFAULT '',
  phone VARCHAR(40) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_coach_assignments (
  coachId       INT NOT NULL,
  sessionDateId INT NOT NULL,
  PRIMARY KEY (coachId, sessionDateId),
  CONSTRAINT fk_dtl_ca_coach FOREIGN KEY (coachId)       REFERENCES dtl_coaches(id) ON DELETE CASCADE,
  CONSTRAINT fk_dtl_ca_date  FOREIGN KEY (sessionDateId) REFERENCES dtl_session_dates(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Vendors (V3): Dare-owned, keyed by the Supabase auth user id (Dare keeps its
-- own vendor login). Kept separate from PKLball+'s `vendors` table, which
-- requires an int users.id owner we don't share.
CREATE TABLE IF NOT EXISTS dtl_vendors (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  supabaseUserId VARCHAR(64) NULL UNIQUE,
  businessName   VARCHAR(200) NOT NULL,
  contactEmail   VARCHAR(320) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS dtl_vendor_posts (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  vendorId  INT NOT NULL,
  title     VARCHAR(255) NOT NULL,
  body      TEXT NULL,
  imageUrl  TEXT NULL,
  linkUrl   TEXT NULL,
  status    ENUM('draft','pending_approval','approved','archived') NOT NULL DEFAULT 'pending_approval',
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dtl_vpost_vendor (vendorId),
  CONSTRAINT fk_dtl_vpost_vendor FOREIGN KEY (vendorId) REFERENCES dtl_vendors(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
