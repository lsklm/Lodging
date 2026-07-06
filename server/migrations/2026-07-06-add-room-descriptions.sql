ALTER TABLE rooms
  ADD COLUMN description_en VARCHAR(255) NULL AFTER name_et,
  ADD COLUMN description_et VARCHAR(255) NULL AFTER description_en;

UPDATE rooms
SET
  description_en = 'Spacious room for a family or group.',
  description_et = 'Avar tuba perele või seltskonnale.'
WHERE id = 'big-hotel-room'
  AND description_en IS NULL
  AND description_et IS NULL;

UPDATE rooms
SET
  description_en = 'Small private room for two with quiet seaside atmosphere.',
  description_et = 'Väike privaatne tuba kahele mereäärse rahuga.'
WHERE id IN ('captains-suite', 'captains-cabin')
  AND description_en IS NULL
  AND description_et IS NULL;
