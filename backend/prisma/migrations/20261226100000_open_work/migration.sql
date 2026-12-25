-- Online, part-time and project work: a deadline or hours a week in place of
-- one time slot, and a mark for work students can do. Adds columns only, so
-- jobs with a slot stay as they are. Rollback: down.sql.
ALTER TABLE "jobs" ADD COLUMN "due_at" TIMESTAMP(3),
ADD COLUMN "begins_at" TIMESTAMP(3),
ADD COLUMN "days_per_week" INTEGER,
ADD COLUMN "hours_per_day" INTEGER,
ADD COLUMN "student_friendly" BOOLEAN NOT NULL DEFAULT false;
