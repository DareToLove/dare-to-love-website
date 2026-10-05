-- Paddle rental on registration, and the club shop (Lillian, 2026-09-28).
--
-- The paddle answer lives beside the registration rather than on it, so the
-- dtl_registrations shape PKLball+ reads stays as it is. amountCents on the
-- registration already includes any rental paid online; rentalCents here says
-- how much of it was the paddle.
CREATE TABLE IF NOT EXISTS dtl_registration_paddles (
  registrationId INT NOT NULL PRIMARY KEY,
  -- own | rent_online | rent_court | buy
  choice         VARCHAR(16) NOT NULL,
  nights         INT NOT NULL DEFAULT 0,
  rentalCents    INT NOT NULL DEFAULT 0,
  createdAt      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dtl_paddle_reg FOREIGN KEY (registrationId)
    REFERENCES dtl_registrations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dtl_shop_products (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(160) NOT NULL,
  description TEXT NULL,
  -- Pre-HST, like every other price on the site.
  priceCents  INT NOT NULL,
  -- NULL = not tracked (always buyable); 0 = sold out, interest form only.
  stock       INT NULL,
  imageUrl    VARCHAR(500) NULL,
  active      TINYINT(1) NOT NULL DEFAULT 1,
  sortOrder   INT NOT NULL DEFAULT 0,
  createdAt   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dtl_shop_orders (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  confirmationToken CHAR(64) NOT NULL,
  productId         INT NOT NULL,
  -- Copied at purchase, so a later price or name edit does not rewrite history.
  productName       VARCHAR(160) NOT NULL,
  quantity          INT NOT NULL,
  unitCents         INT NOT NULL,
  -- quantity x unitCents, pre-HST and pre card fee.
  amountCents       INT NOT NULL,
  firstName         VARCHAR(100) NOT NULL,
  lastName          VARCHAR(100) NOT NULL,
  email             VARCHAR(320) NOT NULL,
  phone             VARCHAR(40) NOT NULL,
  pickupNote        VARCHAR(500) NULL,
  paymentMethod     VARCHAR(16) NOT NULL,
  -- pending_payment | paid | picked_up | cancelled
  status            VARCHAR(16) NOT NULL DEFAULT 'pending_payment',
  etransferRef      VARCHAR(16) NULL,
  stripeCheckoutId  VARCHAR(255) NULL,
  paidAt            TIMESTAMP NULL,
  createdAt         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dtl_shop_order_token (confirmationToken),
  KEY idx_dtl_shop_order_status (status, createdAt)
);

CREATE TABLE IF NOT EXISTS dtl_shop_interest (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  -- NULL when the interest came from somewhere with no product, like the
  -- registration form's "interested in buying a paddle".
  productId INT NULL,
  name      VARCHAR(200) NOT NULL,
  email     VARCHAR(320) NOT NULL,
  phone     VARCHAR(40) NULL,
  message   TEXT NULL,
  source    VARCHAR(32) NOT NULL DEFAULT 'shop',
  handledAt TIMESTAMP NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dtl_shop_interest_open (handledAt, createdAt)
);

-- An ambassador asks for a code for one of their players; staff approve or
-- turn it down on /admin/code-requests (Lillian, 2026-09-30). Nothing is minted
-- until staff approve, so an ambassador cannot hand out free nights alone.
CREATE TABLE IF NOT EXISTS dtl_code_requests (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  sessionId    INT NOT NULL,
  requestedBy  VARCHAR(320) NOT NULL,
  playerName   VARCHAR(200) NOT NULL,
  playerEmail  VARCHAR(320) NOT NULL,
  -- free_nights | amount_off
  kind         VARCHAR(16) NOT NULL,
  -- Nights for free_nights, cents for amount_off.
  quantity     INT NOT NULL,
  reason       VARCHAR(500) NOT NULL,
  -- pending | approved | declined
  status       VARCHAR(16) NOT NULL DEFAULT 'pending',
  code         VARCHAR(40) NULL,
  decidedBy    VARCHAR(320) NULL,
  decidedAt    TIMESTAMP NULL,
  createdAt    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dtl_code_requests_status (status, createdAt)
);
