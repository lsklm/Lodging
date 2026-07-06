-- Adds temporary hold expiry for payment-pending bookings.

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS hold_expires_at TIMESTAMP NULL AFTER payment_status,
  ADD INDEX IF NOT EXISTS index_bookings_hold_expires_at (hold_expires_at);
