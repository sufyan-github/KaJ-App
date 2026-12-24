-- When each account last used the app, so that a daily charge nobody uses is
-- pointed out after 7 days and stopped after 30. Rollback: down.sql.

-- CreateTable
CREATE TABLE "subscription_activity" (
    "user_id" UUID NOT NULL,
    "last_open_at" TIMESTAMP(3) NOT NULL,
    "away_days" INTEGER,
    "stop_attempts" INTEGER NOT NULL DEFAULT 0,
    "next_stop_at" TIMESTAMP(3),
    "stopped_at" TIMESTAMP(3),
    "stopped_away_days" INTEGER,

    CONSTRAINT "subscription_activity_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "subscription_activity" ADD CONSTRAINT "subscription_activity_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- App use was not recorded before today: every existing account starts
-- counting now, so nobody is stopped for days that were never measured.
INSERT INTO "subscription_activity" ("user_id", "last_open_at")
SELECT "id", (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') FROM "users";
