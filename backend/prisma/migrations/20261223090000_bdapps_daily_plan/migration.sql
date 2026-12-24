-- The carrier charges Tk 2.78/day once a subscriber verifies the BDApps OTP.
-- Without this plan the API has nothing to attach that subscription to, so a
-- paying subscriber would get no access. An existing plan is left untouched.
INSERT INTO "subscription_plans" (
  "code", "name_en", "name_bn", "description_en", "description_bn",
  "price_poisha", "currency", "duration_days", "feature_keys",
  "is_active", "sort_order", "updated_at"
) VALUES (
  'bdapps-daily',
  'Daily subscription',
  'দৈনিক সাবস্ক্রিপশন',
  'Tk 2.78/day including VAT, renews daily through Robi/Cirkle.',
  '৳২.৭৮/দিন (ভ্যাটসহ), প্রতিদিন নবায়ন (রবি/সার্কেল)।',
  278, 'BDT', 1,
  ARRAY['DIRECT_CONTACT', 'JOB_APPLICATION', 'JOB_POSTING', 'WORKER_DISCOVERY', 'WORKER_HIRING'],
  true, 0, CURRENT_TIMESTAMP
) ON CONFLICT ("code") DO NOTHING;
