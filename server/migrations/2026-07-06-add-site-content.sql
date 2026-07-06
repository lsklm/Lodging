CREATE TABLE IF NOT EXISTS site_content (
  key_name VARCHAR(80) PRIMARY KEY,
  value_en TEXT NOT NULL,
  value_et TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO site_content (key_name, value_en, value_et)
VALUES
  ('guesthouse_name', 'Keri Magama Guesthouse', 'Keri Magama külalistemaja'),
  ('footer_organization', 'NGO Keri Selts', 'MTÜ Keri Selts'),
  ('footer_email', 'hotel@keri.ee', 'hotel@keri.ee'),
  ('hero_eyebrow', 'Two rooms and sauna', 'Kaks tuba ja saun'),
  ('hero_title', 'Book a quiet stay by the coast.', 'Broneeri rahulik puhkus mere ääres.'),
  ('hero_description', 'Choose your dates, select a room, add sauna time, and continue to checkout when the backend is connected.', 'Vali kuupäevad, tuba ja saunaaeg ning jätka maksmisega, kui taustasüsteem on ühendatud.')
ON DUPLICATE KEY UPDATE
  key_name = VALUES(key_name);
