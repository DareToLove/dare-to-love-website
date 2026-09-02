-- Sending one message to a lot of members, and the opt-out that has to come
-- with it.
--
-- ** This runs on the shared Aiven MySQL, not on Supabase. **
-- `npm run migrate -- 0043_email_blasts.sql --dry-run` first.
--
-- Lillian's P4 item: an email blast to all members, Constant Contact style -
-- tournaments, vendor promos, event announcements. The blast is the easy half.
-- The half that has to exist first is CASL: a commercial message to a Canadian
-- address must identify the sender, carry a working one-click unsubscribe, and
-- honour it within ten days. So the opt-out table lands in the same migration
-- as the blast, and nothing sends without checking it.
--
-- ## Why opt-outs are keyed on email
--
-- Because that is the only key the club has, and it is the key the law is
-- about. An address that has opted out is out whichever member, household or
-- booking it belongs to.
--
-- ## What this does not stop
--
-- Booking confirmations, payment reminders, rosters and birthday greetings.
-- Those are transactional - about something the member asked for - and are
-- exempt. Somebody who opts out of announcements must still be told where to
-- turn up on Tuesday.
--
-- Apply this BEFORE deploying the email screens.

CREATE TABLE IF NOT EXISTS dtl_email_optouts (
  email     VARCHAR(320) NOT NULL PRIMARY KEY,
  -- What they said, when the unsubscribe page offered them a box. Usually "".
  reason    VARCHAR(255) NOT NULL DEFAULT '',
  -- 'unsubscribe' is the member's own click. 'bounce' and 'complaint' are for
  -- when the club starts reading Resend's webhooks; both mean stop sending.
  source    ENUM('unsubscribe','bounce','complaint','staff') NOT NULL DEFAULT 'unsubscribe',
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One message the club sent, kept as the record of what went to whom.
--
-- The audience is stored as the filters it was chosen with rather than as a
-- list of addresses: the list is thousands of rows per send, and the question
-- staff actually ask afterwards is "who did this go to", which the filters
-- answer in one line.
CREATE TABLE IF NOT EXISTS dtl_email_blasts (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  subject      VARCHAR(200) NOT NULL,
  body         TEXT NOT NULL,
  -- The segment, as chosen: "" in any column means "no filter on this".
  audienceCity    VARCHAR(80) NOT NULL DEFAULT '',
  audienceRegion  VARCHAR(80) NOT NULL DEFAULT '',
  audienceCountry VARCHAR(80) NOT NULL DEFAULT '',
  audienceBracket VARCHAR(20) NOT NULL DEFAULT '',
  -- How many addresses the send was attempted to, and how many Resend took.
  recipientCount INT NOT NULL DEFAULT 0,
  sentCount      INT NOT NULL DEFAULT 0,
  sentBy       VARCHAR(320) NOT NULL DEFAULT '',
  createdAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dtl_email_blasts_created (createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per address a blast actually reached.
--
-- A send of any size cannot finish inside one serverless request: Resend rate
-- limits to a couple of messages a second, so eight hundred members is minutes
-- of work and the function is killed long before that. Without a record of who
-- has already been reached, the obvious recovery - press Send again - mails
-- everybody twice, which is the one thing an anti-spam law cares about.
--
-- So a send is resumable: each successful message writes a row here, and
-- continuing a blast skips whoever is already in it. The primary key is the
-- guard, not a convention.
CREATE TABLE IF NOT EXISTS dtl_email_blast_sends (
  blastId   INT NOT NULL,
  email     VARCHAR(320) NOT NULL,
  sentAt    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (blastId, email),
  CONSTRAINT fk_dtl_blast_sends_blast FOREIGN KEY (blastId)
    REFERENCES dtl_email_blasts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- When the waiver consent request was last emailed to a registrant.
--
-- Same problem, smaller: the outstanding list is hundreds of people, the send
-- cannot finish in one request, and re-pressing the button has to continue
-- rather than start again. Null means nobody has ever been asked, and those
-- come first.
ALTER TABLE dtl_registrations
  ADD COLUMN consentRequestedAt DATETIME NULL AFTER waiverAcceptedAt;
