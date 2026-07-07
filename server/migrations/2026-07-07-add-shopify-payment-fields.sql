-- Adds explicit Shopify payment identifiers for draft-order checkout flow.

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS shopify_draft_order_id VARCHAR(128) NULL AFTER hold_expires_at,
  ADD COLUMN IF NOT EXISTS shopify_invoice_url TEXT NULL AFTER shopify_draft_order_id;
