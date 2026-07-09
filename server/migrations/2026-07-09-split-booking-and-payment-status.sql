UPDATE bookings
SET payment_status = 'paid'
WHERE status = 'paid'
  AND payment_status <> 'paid';

UPDATE bookings
SET payment_status = 'pending'
WHERE status = 'payment_pending'
  AND payment_status = 'none';

UPDATE bookings
SET status = 'confirmed'
WHERE status = 'paid';

UPDATE bookings
SET status = 'pending'
WHERE status = 'payment_pending';

ALTER TABLE bookings
  MODIFY status ENUM('pending', 'confirmed', 'cancelled', 'expired') NOT NULL DEFAULT 'pending';
