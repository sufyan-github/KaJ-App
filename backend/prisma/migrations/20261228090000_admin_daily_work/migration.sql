-- Admin daily work: the money subscriptions bring in, what the carrier says it
-- really was, a monthly target, and the switch that sends every new post to
-- staff first. Adds two tables and two settings. Rollback: down.sql.

-- CreateTable
CREATE TABLE "subscription_charge_days" (
    "user_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "amount_poisha" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_charge_days_pkey" PRIMARY KEY ("user_id","day")
);

-- CreateTable
CREATE TABLE "subscription_statements" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "from_day" DATE NOT NULL,
    "to_day" DATE NOT NULL,
    "amount_poisha" BIGINT NOT NULL,
    "note" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_statements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_statements_days_check" CHECK ("from_day" <= "to_day"),
    CONSTRAINT "subscription_statements_amount_check" CHECK ("amount_poisha" >= 0)
);

-- CreateIndex
CREATE INDEX "subscription_charge_days_day_idx" ON "subscription_charge_days"("day");

-- CreateIndex
CREATE INDEX "subscription_statements_from_day_idx" ON "subscription_statements"("from_day");

-- AddForeignKey
ALTER TABLE "subscription_charge_days" ADD CONSTRAINT "subscription_charge_days_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The days already known: a first charge the operator confirmed, and each
-- renewal seen since. Days on which nobody asked the operator are not known.
INSERT INTO "subscription_charge_days" ("user_id", "day", "amount_poisha")
SELECT known."user_id", known."day", MAX(known."amount_poisha") FROM (
  SELECT p."user_id", ((p."paid_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka')::date AS "day", p."amount_poisha"
  FROM "subscription_payments" p
  WHERE p."status" = 'PAID' AND p."method" = 'OPERATOR_BILLING' AND p."paid_at" IS NOT NULL
  UNION ALL
  SELECT s."user_id", ((a."created_at" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Dhaka')::date, plan."price_poisha"
  FROM "audit_logs" a
  JOIN "subscriptions" s ON s."id"::text = a."entity_id"::text
  JOIN "subscription_plans" plan ON plan."id" = s."plan_id"
  WHERE a."action" = 'subscription.operator-renewed'
) known
GROUP BY known."user_id", known."day";

-- Off: an administrator turns it on.
INSERT INTO "feature_flags" ("key", "is_enabled", "rollout_percent", "updated_at")
VALUES ('job_approval_enabled', false, 100, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "config_settings" ("key", "value_json", "updated_at")
VALUES ('subscription.target', '{"monthlyTaka": 0}', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
