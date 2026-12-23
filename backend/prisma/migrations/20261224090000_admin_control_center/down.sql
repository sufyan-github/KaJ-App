-- The four older flags are left as they are: the code before this migration
-- does not read them.
DELETE FROM "feature_flags"
WHERE "key" IN ('learn_module_enabled', 'community_module_enabled', 'ai_features_enabled');

DELETE FROM "config_settings" WHERE "key" = 'app.notice';
