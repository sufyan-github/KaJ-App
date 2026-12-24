UPDATE "subscription_plans" SET "feature_keys" = array_remove("feature_keys", 'WORK_DIARY');
DELETE FROM "subscription_access_rules" WHERE "feature_key" = 'WORK_DIARY';
DROP TABLE "work_diary_entries";
