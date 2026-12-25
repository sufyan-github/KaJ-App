-- What people make at home: kinds (set by an admin), products with photos,
-- orders with the buyer's wishes. New tables only. Rollback: down.sql.

-- CreateEnum
CREATE TYPE "HomemadeFulfilment" AS ENUM ('PICKUP', 'DELIVERY');

-- CreateEnum
CREATE TYPE "HomemadeOrderStatus" AS ENUM ('REQUESTED', 'OFFERED', 'AGREED', 'CONFIRMED', 'READY', 'RECEIVED', 'DECLINED', 'CANCELLED');

-- CreateTable
CREATE TABLE "homemade_kinds" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "slug" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_bn" TEXT NOT NULL,
    "icon" TEXT,
    "units" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "questions" JSONB NOT NULL DEFAULT '[]',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homemade_kinds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "homemade_shops" (
    "user_id" UUID NOT NULL,
    "about" TEXT,
    "women_buyers_only" BOOLEAN NOT NULL DEFAULT false,
    "paused_until" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homemade_shops_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "homemade_products" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "seller_user_id" UUID NOT NULL,
    "kind_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "price_poisha" BIGINT NOT NULL,
    "unit" TEXT NOT NULL,
    "days_needed" INTEGER NOT NULL,
    "monthly_capacity" INTEGER,
    "can_pickup" BOOLEAN NOT NULL DEFAULT true,
    "can_deliver" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "hidden_at" TIMESTAMP(3),
    "hidden_reason" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homemade_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "homemade_product_photos" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "product_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "homemade_product_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "homemade_orders" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "number" SERIAL NOT NULL,
    "product_id" UUID NOT NULL,
    "buyer_user_id" UUID NOT NULL,
    "seller_user_id" UUID NOT NULL,
    "product_title" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "unit_price_poisha" BIGINT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "needed_by" DATE NOT NULL,
    "wishes" TEXT,
    "answers" JSONB NOT NULL DEFAULT '[]',
    "fulfilment" "HomemadeFulfilment" NOT NULL,
    "status" "HomemadeOrderStatus" NOT NULL DEFAULT 'REQUESTED',
    "offer_total_poisha" BIGINT,
    "offer_ready_by" DATE,
    "offer_note" TEXT,
    "conversation_id" UUID,
    "closed_by_user_id" UUID,
    "close_reason" TEXT,
    "offered_at" TIMESTAMP(3),
    "confirmed_at" TIMESTAMP(3),
    "ready_at" TIMESTAMP(3),
    "received_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "rating" INTEGER,
    "review" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homemade_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "homemade_order_photos" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "order_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "homemade_order_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "homemade_kinds_slug_key" ON "homemade_kinds"("slug");

-- CreateIndex
CREATE INDEX "homemade_products_seller_user_id_idx" ON "homemade_products"("seller_user_id");

-- CreateIndex
CREATE INDEX "homemade_products_kind_id_created_at_idx" ON "homemade_products"("kind_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "homemade_products_location_id_idx" ON "homemade_products"("location_id");

-- CreateIndex
CREATE UNIQUE INDEX "homemade_product_photos_document_id_key" ON "homemade_product_photos"("document_id");

-- CreateIndex
CREATE INDEX "homemade_product_photos_product_id_sort_order_idx" ON "homemade_product_photos"("product_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "homemade_orders_number_key" ON "homemade_orders"("number");

-- CreateIndex
CREATE UNIQUE INDEX "homemade_orders_conversation_id_key" ON "homemade_orders"("conversation_id");

-- CreateIndex
CREATE INDEX "homemade_orders_buyer_user_id_created_at_idx" ON "homemade_orders"("buyer_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "homemade_orders_seller_user_id_status_created_at_idx" ON "homemade_orders"("seller_user_id", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "homemade_orders_product_id_status_idx" ON "homemade_orders"("product_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "homemade_order_photos_document_id_key" ON "homemade_order_photos"("document_id");

-- CreateIndex
CREATE INDEX "homemade_order_photos_order_id_sort_order_idx" ON "homemade_order_photos"("order_id", "sort_order");

-- AddForeignKey
ALTER TABLE "homemade_shops" ADD CONSTRAINT "homemade_shops_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_products" ADD CONSTRAINT "homemade_products_seller_user_id_fkey" FOREIGN KEY ("seller_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_products" ADD CONSTRAINT "homemade_products_kind_id_fkey" FOREIGN KEY ("kind_id") REFERENCES "homemade_kinds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_products" ADD CONSTRAINT "homemade_products_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_product_photos" ADD CONSTRAINT "homemade_product_photos_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "homemade_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_product_photos" ADD CONSTRAINT "homemade_product_photos_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_orders" ADD CONSTRAINT "homemade_orders_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "homemade_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_orders" ADD CONSTRAINT "homemade_orders_buyer_user_id_fkey" FOREIGN KEY ("buyer_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_orders" ADD CONSTRAINT "homemade_orders_seller_user_id_fkey" FOREIGN KEY ("seller_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_orders" ADD CONSTRAINT "homemade_orders_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_order_photos" ADD CONSTRAINT "homemade_order_photos_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "homemade_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "homemade_order_photos" ADD CONSTRAINT "homemade_order_photos_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The order number is said on the phone; four digits from the first one on.
ALTER SEQUENCE "homemade_orders_number_seq" RESTART WITH 1001;

-- The switch an administrator can use; it starts on.
INSERT INTO "feature_flags" ("key", "is_enabled", "rollout_percent", "updated_at")
VALUES ('homemade_enabled', true, 100, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- Selling and ordering are part of the one subscription; looking is free.
INSERT INTO "subscription_access_rules" ("feature_key", "description", "updated_at")
VALUES
  ('HOMEMADE_SELLING', 'Offer home-made products and answer orders', CURRENT_TIMESTAMP),
  ('HOMEMADE_ORDERING', 'Order home-made products (looking is always free)', CURRENT_TIMESTAMP)
ON CONFLICT ("feature_key") DO NOTHING;

UPDATE "subscription_plans"
SET "feature_keys" = array_append("feature_keys", 'HOMEMADE_SELLING')
WHERE 'JOB_APPLICATION' = ANY("feature_keys")
  AND NOT ('HOMEMADE_SELLING' = ANY("feature_keys"));
UPDATE "subscription_plans"
SET "feature_keys" = array_append("feature_keys", 'HOMEMADE_ORDERING')
WHERE 'JOB_APPLICATION' = ANY("feature_keys")
  AND NOT ('HOMEMADE_ORDERING' = ANY("feature_keys"));

-- A first list to start with; an administrator changes and adds to it.
INSERT INTO "homemade_kinds" ("slug", "name_en", "name_bn", "icon", "units", "questions", "sort_order", "updated_at")
VALUES
  ('sewing', 'Sewing and quilts', 'সেলাই ও কাঁথা', 'sewing:pink', ARRAY['পিস', 'সেট'],
   '[{"id":"size","labelBn":"কোন সাইজ?","labelEn":"Which size?","type":"CHOICE","options":["ছোট","মাঝারি","বড়"],"required":true}]', 0, CURRENT_TIMESTAMP),
  ('clothes', 'Clothes', 'পোশাক', 'clothes:purple', ARRAY['পিস', 'সেট'],
   '[{"id":"size","labelBn":"কোন সাইজ?","labelEn":"Which size?","type":"TEXT","options":[],"required":true}]', 1, CURRENT_TIMESTAMP),
  ('pickles-food', 'Pickles and food', 'আচার ও খাবার', 'cooking:orange', ARRAY['কেজি', 'বয়াম', 'প্যাকেট'],
   '[{"id":"taste","labelBn":"ঝাল বা মিষ্টি কেমন হবে?","labelEn":"How spicy or sweet?","type":"TEXT","options":[],"required":false}]', 2, CURRENT_TIMESTAMP),
  ('cakes-sweets', 'Cakes and sweets', 'কেক ও মিষ্টি', 'cake:brown', ARRAY['পাউন্ড', 'কেজি', 'পিস'],
   '[{"id":"flavour","labelBn":"কোন ফ্লেভার?","labelEn":"Which flavour?","type":"TEXT","options":[],"required":true},{"id":"writing","labelBn":"কেকে কী লেখা থাকবে?","labelEn":"What should it say?","type":"TEXT","options":[],"required":false}]', 3, CURRENT_TIMESTAMP),
  ('jute-bags', 'Jute and bags', 'পাট ও ব্যাগ', 'bag:teal', ARRAY['পিস'], '[]', 4, CURRENT_TIMESTAMP),
  ('crafts-jewellery', 'Crafts and jewellery', 'হাতের কাজ ও গয়না', 'gift:blue', ARRAY['পিস', 'সেট'], '[]', 5, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
