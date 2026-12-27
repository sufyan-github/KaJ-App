DELETE FROM "config_settings" WHERE "key" = 'subscription.target';
DELETE FROM "feature_flags" WHERE "key" = 'job_approval_enabled';
DROP TABLE "subscription_statements";
DROP TABLE "subscription_charge_days";
