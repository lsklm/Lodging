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

INSERT INTO room_images (room_id, image_path, sort_order)
SELECT id, image_path, 0
FROM rooms
WHERE image_path IS NOT NULL
  AND image_path <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM room_images
    WHERE room_images.room_id = rooms.id
  );
