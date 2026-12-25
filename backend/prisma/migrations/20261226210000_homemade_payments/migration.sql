-- An advance before the work begins, paid by hand to KAAJ's own bKash number
-- and sent on to the seller. Off until an administrator turns it on. Adds
-- columns and one table only. Rollback: down.sql.

-- CreateEnum
CREATE TYPE "HomemadePaymentKind" AS ENUM ('ADVANCE', 'REST');

-- CreateEnum
CREATE TYPE "HomemadePaymentStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'REJECTED', 'PAYOUT_DUE', 'PAID_OUT', 'REFUND_DUE', 'REFUNDED');

-- AlterTable
ALTER TABLE "homemade_orders" ADD COLUMN     "advance_poisha" BIGINT,
ADD COLUMN     "handed_over_at" TIMESTAMP(3),
ADD COLUMN     "problem_at" TIMESTAMP(3),
ADD COLUMN     "problem_note" TEXT,
ADD COLUMN     "reminders" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "send_fee_poisha" BIGINT,
ADD COLUMN     "started_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "homemade_shops" ADD COLUMN     "advance_percent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "bank_details" TEXT,
ADD COLUMN     "bkash_number" TEXT,
ADD COLUMN     "contact_number" TEXT;

-- CreateTable
CREATE TABLE "homemade_payments" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "order_id" UUID NOT NULL,
    "kind" "HomemadePaymentKind" NOT NULL,
    "amount_poisha" BIGINT NOT NULL,
    "fee_poisha" BIGINT NOT NULL DEFAULT 0,
    "status" "HomemadePaymentStatus" NOT NULL DEFAULT 'SUBMITTED',
    "trx_id" TEXT NOT NULL,
    "active_trx_id" TEXT,
    "active_key" TEXT,
    "sender_number" TEXT NOT NULL,
    "reject_reason" TEXT,
    "verified_at" TIMESTAMP(3),
    "verified_by_id" UUID,
    "sent_trx_id" TEXT,
    "sent_at" TIMESTAMP(3),
    "sent_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homemade_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "homemade_payments_active_trx_id_key" ON "homemade_payments"("active_trx_id");

-- CreateIndex
CREATE UNIQUE INDEX "homemade_payments_active_key_key" ON "homemade_payments"("active_key");

-- CreateIndex
CREATE INDEX "homemade_payments_status_created_at_idx" ON "homemade_payments"("status", "created_at");

-- CreateIndex
CREATE INDEX "homemade_payments_order_id_idx" ON "homemade_payments"("order_id");

-- CreateIndex
CREATE INDEX "homemade_orders_status_handed_over_at_idx" ON "homemade_orders"("status", "handed_over_at");

-- AddForeignKey
ALTER TABLE "homemade_payments" ADD CONSTRAINT "homemade_payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "homemade_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


INSERT INTO "feature_flags" ("key", "is_enabled", "rollout_percent", "updated_at")
VALUES ('homemade_advance_enabled', false, 100, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- No number yet, and at most a tenth in advance: what the 2021 e-commerce
-- guidelines allow without an escrow service.
INSERT INTO "config_settings" ("key", "value_json", "updated_at")
VALUES ('homemade.payment', '{"bkashNumber": "", "maxAdvancePercent": 10, "sendFeeTaka": 5}', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
