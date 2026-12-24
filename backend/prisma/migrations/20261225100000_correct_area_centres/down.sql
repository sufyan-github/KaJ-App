UPDATE "locations" AS l
SET "lat" = c.new_lat, "lng" = c.new_lng, "updated_at" = CURRENT_TIMESTAMP
FROM (VALUES
  ('Shaheb Bazar', 24.364800, 88.600100, 24.365500, 88.598500),
  ('Hetem Khan', 24.372000, 88.592400, 24.370500, 88.596000),
  ('Padma R/A', 24.378500, 88.622600, 24.374500, 88.613500),
  ('University of Rajshahi', 24.371300, 88.642200, 24.369500, 88.638500),
  ('Talaimari', 24.361700, 88.626900, 24.360500, 88.623500),
  ('Kazla', 24.364400, 88.632800, 24.364000, 88.634000),
  ('Binodpur', 24.367700, 88.644700, 24.374500, 88.643000),
  ('Laxmipur', 24.373900, 88.582100, 24.372000, 88.587000),
  ('Court', 24.373300, 88.562600, 24.377000, 88.568000),
  ('Shah Makhdum', 24.393600, 88.607700, 24.405000, 88.612000),
  ('Uposhohor', 24.380500, 88.598500, 24.384500, 88.613000),
  ('Novotheatre', 24.368900, 88.571500, 24.392000, 88.620000)
) AS c (name_en, old_lat, old_lng, new_lat, new_lng)
WHERE l."type" = 'AREA' AND l."name_en" = c.name_en
  AND l."lat" = c.old_lat AND l."lng" = c.old_lng;
