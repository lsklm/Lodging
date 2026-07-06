SET FOREIGN_KEY_CHECKS = 0;

UPDATE rooms
SET id = 'captains-cabin',
    name_en = 'Captain''s Cabin',
    name_et = 'Kapteni kajut'
WHERE id = 'captains-suite';

UPDATE room_price_tiers
SET room_id = 'captains-cabin'
WHERE room_id = 'captains-suite';

UPDATE booking_rooms
SET room_id = 'captains-cabin'
WHERE room_id = 'captains-suite';

UPDATE room_blocks
SET room_id = 'captains-cabin'
WHERE room_id = 'captains-suite';

SET FOREIGN_KEY_CHECKS = 1;
