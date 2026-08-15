-- Summer camp full-week rate goes from $275 to $300 pre-tax (club instruction,
-- August 2026). Registrations already taken keep the amount they were sold at:
-- dtl_registrations stores its own amountCents, so only the offer changes.
UPDATE dtl_price_options po
  JOIN dtl_sessions s ON s.id = po.sessionId
  JOIN dtl_programs p ON p.id = s.programId
   SET po.amountCents = 30000
 WHERE p.slug = 'summer-camp'
   AND po.kind = 'season'
   AND po.amountCents = 27500;
