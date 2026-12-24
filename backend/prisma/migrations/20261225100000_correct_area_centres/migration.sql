-- Some reference centres of the Rajshahi areas were wrong: Novotheatre by
-- 5.5 km, Uposhohor 1.5, Shah Makhdum 1.3, Padma R/A 1.0. A job without its own
-- pin uses the centre for check-in, so workers at the real place were refused.
-- The loader never moves a centre that is set, so existing rows are moved here,
-- only where they still hold the old reference value: a centre an
-- administrator has changed is left alone. Rollback: down.sql.
UPDATE "locations" AS l
SET "lat" = c.new_lat, "lng" = c.new_lng, "updated_at" = CURRENT_TIMESTAMP
FROM (VALUES
  ('Shaheb Bazar', 24.365500, 88.598500, 24.364800, 88.600100),
  ('Hetem Khan', 24.370500, 88.596000, 24.372000, 88.592400),
  ('Padma R/A', 24.374500, 88.613500, 24.378500, 88.622600),
  ('University of Rajshahi', 24.369500, 88.638500, 24.371300, 88.642200),
  ('Talaimari', 24.360500, 88.623500, 24.361700, 88.626900),
  ('Kazla', 24.364000, 88.634000, 24.364400, 88.632800),
  ('Binodpur', 24.374500, 88.643000, 24.367700, 88.644700),
  ('Laxmipur', 24.372000, 88.587000, 24.373900, 88.582100),
  ('Court', 24.377000, 88.568000, 24.373300, 88.562600),
  ('Shah Makhdum', 24.405000, 88.612000, 24.393600, 88.607700),
  ('Uposhohor', 24.384500, 88.613000, 24.380500, 88.598500),
  ('Novotheatre', 24.392000, 88.620000, 24.368900, 88.571500)
) AS c (name_en, old_lat, old_lng, new_lat, new_lng)
WHERE l."type" = 'AREA' AND l."name_en" = c.name_en
  AND l."lat" = c.old_lat AND l."lng" = c.old_lng;
