DELETE FROM "config_settings" WHERE "key" = 'homemade.payment';
DELETE FROM "feature_flags" WHERE "key" = 'homemade_advance_enabled';
DROP TABLE "homemade_payments";
DROP TYPE "HomemadePaymentStatus";
DROP TYPE "HomemadePaymentKind";
DROP INDEX "homemade_orders_status_handed_over_at_idx";
ALTER TABLE "homemade_orders" DROP COLUMN "advance_poisha", DROP COLUMN "send_fee_poisha", DROP COLUMN "started_at", DROP COLUMN "handed_over_at", DROP COLUMN "reminders", DROP COLUMN "problem_at", DROP COLUMN "problem_note";
ALTER TABLE "homemade_shops" DROP COLUMN "advance_percent", DROP COLUMN "contact_number", DROP COLUMN "bkash_number", DROP COLUMN "bank_details";
