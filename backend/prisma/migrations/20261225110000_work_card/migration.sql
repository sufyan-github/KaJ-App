-- The public work card of a verified worker. A row exists only after the
-- worker turns the card on; turning it off clears the code, so an old QR
-- never works again. Rollback: down.sql.

-- CreateTable
CREATE TABLE "work_cards" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v7(),
    "user_id" UUID NOT NULL,
    "code" TEXT,
    "show_photo" BOOLEAN NOT NULL DEFAULT true,
    "views_month" DATE,
    "views" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_cards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "work_cards_user_id_key" ON "work_cards"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_cards_code_key" ON "work_cards"("code");

-- AddForeignKey
ALTER TABLE "work_cards" ADD CONSTRAINT "work_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
