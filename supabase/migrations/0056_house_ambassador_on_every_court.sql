-- Names the club's own ambassador account on every existing court.
--
-- Runs on the shared Aiven MySQL (`npm run migrate -- 0056_house_ambassador_on_every_court.sql`).
-- New venues get the same row from createVenue (src/lib/queries/venues.ts),
-- using HOUSE_AMBASSADOR in src/lib/queries/ambassadors.ts - keep the address
-- here in step with that constant.
--
-- INSERT IGNORE against uq_dtl_ambassador_session_email makes it safe to rerun,
-- and leaves alone any court that already lists this address.
--
-- The account itself is separate, on Supabase:
--   npm run create-user -- admin@ambassador.ca --role ambassador
-- Its rows link to it on its first sign-in (linkAmbassadorAccount).

INSERT IGNORE INTO dtl_session_ambassadors (sessionId, email, name)
SELECT id, 'admin@ambassador.ca', 'DTL Admin' FROM dtl_sessions;
