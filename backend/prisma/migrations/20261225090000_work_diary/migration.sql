-- The worker's own diary: days worked, money earned, still owed and spent,
-- also for work found outside KAAJ. Private to its owner; money is poisha.
-- Rollback: down.sql.

-- CreateTable
CREATE TABLE "work_diary_entries" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "user_id" UUID NOT NULL,
    "work_date" DATE NOT NULL,
    "title" TEXT NOT NULL,
    "amount_poisha" BIGINT NOT NULL,
    "received_poisha" BIGINT NOT NULL,
    "expense_poisha" BIGINT NOT NULL DEFAULT 0,
    "minutes_worked" INTEGER,
    "overtime_minutes" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_diary_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "work_diary_entries_title_check" CHECK (btrim("title") <> ''),
    CONSTRAINT "work_diary_entries_money_check" CHECK (
      "amount_poisha" > 0 AND "received_poisha" >= 0
      AND "received_poisha" <= "amount_poisha" AND "expense_poisha" >= 0
    ),
    CONSTRAINT "work_diary_entries_minutes_check" CHECK (
      ("minutes_worked" IS NULL OR "minutes_worked" BETWEEN 0 AND 1440)
      AND ("overtime_minutes" IS NULL OR "overtime_minutes" BETWEEN 0 AND 1440)
    )
);

-- CreateIndex
CREATE INDEX "work_diary_entries_user_id_work_date_idx" ON "work_diary_entries"("user_id", "work_date");

-- AddForeignKey
ALTER TABLE "work_diary_entries" ADD CONSTRAINT "work_diary_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Writing needs a subscription, reading never does. Without a rule a feature
-- is free, so the rule ships with it; the admin console can change it.
INSERT INTO "subscription_access_rules" ("feature_key", "description", "updated_at")
VALUES ('WORK_DIARY', 'Write in the work diary (reading is always free)', CURRENT_TIMESTAMP)
ON CONFLICT ("feature_key") DO NOTHING;

-- Plans that list what they unlock and cover applying for work cover this too.
UPDATE "subscription_plans"
SET "feature_keys" = array_append("feature_keys", 'WORK_DIARY')
WHERE 'JOB_APPLICATION' = ANY("feature_keys")
  AND NOT ('WORK_DIARY' = ANY("feature_keys"));
