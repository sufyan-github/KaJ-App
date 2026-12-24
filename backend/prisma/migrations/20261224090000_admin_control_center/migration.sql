-- Admin control centre: switches the API now obeys, and the home notice.
--
-- chat_enabled, business_module_enabled, disputes_enabled and
-- featured_jobs_enabled existed before but no code read them, so their saved
-- value never meant anything while the features were live. They start ON here;
-- otherwise deploying would switch live features off.
INSERT INTO "feature_flags" ("key", "is_enabled", "rollout_percent", "updated_at") VALUES
  ('chat_enabled', true, 100, CURRENT_TIMESTAMP),
  ('disputes_enabled', true, 100, CURRENT_TIMESTAMP),
  ('featured_jobs_enabled', true, 100, CURRENT_TIMESTAMP),
  ('business_module_enabled', true, 100, CURRENT_TIMESTAMP),
  ('learn_module_enabled', true, 100, CURRENT_TIMESTAMP),
  ('community_module_enabled', true, 100, CURRENT_TIMESTAMP),
  ('ai_features_enabled', true, 100, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO UPDATE SET
  "is_enabled" = true,
  "rollout_percent" = 100,
  "updated_at" = CURRENT_TIMESTAMP;

INSERT INTO "config_settings" ("key", "value_json", "updated_at") VALUES (
  'app.notice',
  '{"enabled":false,"titleBn":"","titleEn":"","bodyBn":"","bodyEn":"","endsAt":null}',
  CURRENT_TIMESTAMP
) ON CONFLICT ("key") DO NOTHING;
