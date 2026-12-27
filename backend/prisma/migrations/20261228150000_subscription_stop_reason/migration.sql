-- Why somebody stopped the daily charge, when they chose to say. Adds one
-- empty column. Rollback: down.sql.
ALTER TABLE "subscriptions" ADD COLUMN "stop_reason" TEXT;
