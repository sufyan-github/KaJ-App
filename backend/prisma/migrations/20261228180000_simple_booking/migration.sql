-- The simple booking flow: the customer sees whether the chosen worker has
-- seen the news, and a request sent to one worker is never shown to others.
-- Adds two columns, one of them with a default. Rollback: down.sql.
ALTER TABLE "assignments" ADD COLUMN "worker_seen_at" TIMESTAMP(3);
ALTER TABLE "jobs" ADD COLUMN "invite_only" BOOLEAN NOT NULL DEFAULT false;
