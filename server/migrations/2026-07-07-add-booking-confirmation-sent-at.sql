-- Tracks whether paid booking confirmation email has been sent.

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS confirmation_sent_at TIMESTAMP NULL AFTER shopify_order_id;
