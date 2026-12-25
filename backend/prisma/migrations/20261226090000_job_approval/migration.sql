-- A kind of work marked "Jobs need manual approval" now really waits for a
-- person: the post stays a draft with the time it was sent, and a refusal
-- leaves its reason for the poster. Adds columns only. Rollback: down.sql.
ALTER TABLE "jobs" ADD COLUMN "approval_requested_at" TIMESTAMP(3),
ADD COLUMN "approval_note" TEXT;

-- CreateIndex
CREATE INDEX "jobs_approval_requested_at_idx" ON "jobs"("approval_requested_at");
