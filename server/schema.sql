-- Keri lodging backend schema for MariaDB.
-- Import with: mysql -h DB_HOST -u DB_USER -p DB_NAME < server/schema.sql

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS rooms (
  id VARCHAR(64) PRIMARY KEY,
  name_en VARCHAR(160) NOT NULL,
  name_et VARCHAR(160) NOT NULL,
  description_en VARCHAR(255) NULL,
  description_et VARCHAR(255) NULL,
  image_path VARCHAR(255) NULL,
  sleeps TINYINT UNSIGNED NOT NULL,
  price_unit ENUM('guest', 'room') NOT NULL DEFAULT 'guest',
  active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_price_tiers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id VARCHAR(64) NOT NULL,
  min_guests TINYINT UNSIGNED NOT NULL DEFAULT 1,
  price_per_night DECIMAL(10,2) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_room_tier (room_id, min_guests),
  CONSTRAINT fk_room_price_tiers_room
    FOREIGN KEY (room_id) REFERENCES rooms (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_images (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id VARCHAR(64) NOT NULL,
  image_path VARCHAR(255) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY index_room_images_room (room_id, sort_order, id),
  CONSTRAINT fk_room_images_room
    FOREIGN KEY (room_id) REFERENCES rooms (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sauna_options (
  id VARCHAR(64) PRIMARY KEY,
  name_en VARCHAR(160) NOT NULL,
  name_et VARCHAR(160) NOT NULL,
  price_per_hour DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transport_options (
  id VARCHAR(64) PRIMARY KEY,
  name_en VARCHAR(160) NOT NULL,
  name_et VARCHAR(160) NOT NULL,
  description_en VARCHAR(255) NULL,
  description_et VARCHAR(255) NULL,
  price_per_person DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS site_content (
  key_name VARCHAR(80) PRIMARY KEY,
  value_en TEXT NOT NULL,
  value_et TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  guests TINYINT UNSIGNED NOT NULL,
  sauna_option_id VARCHAR(64) NOT NULL DEFAULT 'none',
  sauna_evenings TINYINT UNSIGNED NOT NULL DEFAULT 0,
  sauna_hours TINYINT UNSIGNED NOT NULL DEFAULT 0,
  transport_option_id VARCHAR(64) NOT NULL DEFAULT 'none',
  room_total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  sauna_total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  transport_total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  currency CHAR(3) NOT NULL DEFAULT 'EUR',
  customer_name VARCHAR(160) NULL,
  customer_email VARCHAR(255) NULL,
  customer_phone VARCHAR(80) NULL,
  customer_message TEXT NULL,
  status ENUM('pending', 'payment_pending', 'paid', 'confirmed', 'cancelled', 'expired') NOT NULL DEFAULT 'pending',
  payment_status ENUM('none', 'pending', 'paid', 'failed', 'refunded') NOT NULL DEFAULT 'none',
  hold_expires_at TIMESTAMP NULL,
  shopify_draft_order_id VARCHAR(128) NULL,
  shopify_invoice_url TEXT NULL,
  shopify_checkout_id VARCHAR(128) NULL,
  shopify_order_id VARCHAR(128) NULL,
  confirmation_sent_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY index_bookings_dates (check_in, check_out),
  KEY index_bookings_status (status),
  KEY index_bookings_hold_expires_at (hold_expires_at),
  CONSTRAINT fk_bookings_sauna
    FOREIGN KEY (sauna_option_id) REFERENCES sauna_options (id),
  CONSTRAINT fk_bookings_transport
    FOREIGN KEY (transport_option_id) REFERENCES transport_options (id),
  CONSTRAINT check_booking_dates CHECK (check_out > check_in)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_rooms (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT UNSIGNED NOT NULL,
  room_id VARCHAR(64) NOT NULL,
  guests TINYINT UNSIGNED NOT NULL,
  nightly_price DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_booking_room (booking_id, room_id),
  CONSTRAINT fk_booking_rooms_booking
    FOREIGN KEY (booking_id) REFERENCES bookings (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_booking_rooms_room
    FOREIGN KEY (room_id) REFERENCES rooms (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_blocks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id VARCHAR(64) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY index_room_blocks_dates (room_id, start_date, end_date),
  CONSTRAINT fk_room_blocks_room
    FOREIGN KEY (room_id) REFERENCES rooms (id)
    ON DELETE CASCADE,
  CONSTRAINT check_room_block_dates CHECK (end_date > start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO rooms (id, name_en, name_et, description_en, description_et, sleeps, price_unit, sort_order)
VALUES
  ('big-hotel-room', 'Big hotel room', 'Suur hotellituba', 'Spacious room for a family or group.', 'Avar tuba perele või seltskonnale.', 5, 'guest', 1),
  ('captains-cabin', 'Captain''s Cabin', 'Kapteni kajut', 'Small private room for two with quiet seaside atmosphere.', 'Väike privaatne tuba kahele mereäärse rahuga.', 2, 'room', 2)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_et = VALUES(name_et),
  description_en = VALUES(description_en),
  description_et = VALUES(description_et),
  sleeps = VALUES(sleeps),
  price_unit = VALUES(price_unit),
  sort_order = VALUES(sort_order);

INSERT INTO room_price_tiers (room_id, min_guests, price_per_night)
VALUES
  ('big-hotel-room', 1, 30.00),
  ('big-hotel-room', 2, 60.00),
  ('big-hotel-room', 3, 90.00),
  ('captains-cabin', 1, 60.00)
ON DUPLICATE KEY UPDATE
  price_per_night = VALUES(price_per_night);

INSERT INTO sauna_options (id, name_en, name_et, price_per_hour, sort_order)
VALUES
  ('none', 'No sauna', 'Ilma saunata', 0.00, 1),
  ('evening', 'Evening sauna', 'Õhtune saun', 40.00, 2)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_et = VALUES(name_et),
  price_per_hour = VALUES(price_per_hour),
  sort_order = VALUES(sort_order);

INSERT INTO transport_options (
  id,
  name_en,
  name_et,
  description_en,
  description_et,
  price_per_person,
  sort_order
)
VALUES
  ('none', 'No boat transfer', 'Ilma paaditranspordita', 'I will arrange transport myself', 'Korraldan transpordi ise', 0.00, 1),
  ('boat-trip-leppneeme', 'Boat trip to the island and back', 'Paadisõit saarele ja tagasi', 'From Leppneeme', 'Leppneemest', 50.00, 2)
ON DUPLICATE KEY UPDATE
  name_en = VALUES(name_en),
  name_et = VALUES(name_et),
  description_en = VALUES(description_en),
  description_et = VALUES(description_et),
  price_per_person = VALUES(price_per_person),
  sort_order = VALUES(sort_order);

INSERT INTO site_content (key_name, value_en, value_et)
VALUES
  ('guesthouse_name', 'Keri Magama Guesthouse', 'Keri Magama külalistemaja'),
  ('footer_organization', 'NGO Keri Selts', 'MTÜ Keri Selts'),
  ('footer_email', 'hotel@keri.ee', 'hotel@keri.ee'),
  ('hero_eyebrow', 'Two rooms and sauna', 'Kaks tuba ja saun'),
  ('hero_title', 'Book a quiet stay by the coast.', 'Broneeri rahulik puhkus mere ääres.'),
  ('hero_description', 'Choose your dates, room, and extras. Your booking is confirmed after secure payment.', 'Vali kuupäevad, tuba ja lisateenused ning kinnita broneering turvalise maksega.')
ON DUPLICATE KEY UPDATE
  value_en = VALUES(value_en),
  value_et = VALUES(value_et);
