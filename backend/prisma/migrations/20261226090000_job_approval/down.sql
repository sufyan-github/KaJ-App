DROP INDEX "jobs_approval_requested_at_idx";
ALTER TABLE "jobs" DROP COLUMN "approval_requested_at", DROP COLUMN "approval_note";
