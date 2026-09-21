-- Keep cancelled bookings out of capacity calculations; retain payment history.
ALTER TABLE dtl_registrations
  ADD COLUMN deletedAt TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN refundedAt TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN refundGivenOn DATE NULL DEFAULT NULL,
  ADD COLUMN refundAmountCents INT UNSIGNED NULL DEFAULT NULL,
  ADD COLUMN refundReference VARCHAR(255) NULL DEFAULT NULL,
  ADD COLUMN refundRecordedBy VARCHAR(254) NULL DEFAULT NULL;
