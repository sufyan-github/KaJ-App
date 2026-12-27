-- A review of a home-made order can be hidden by staff, like the reviews of
-- jobs (reviews.is_visible). Adds one empty column. Rollback: down.sql.
ALTER TABLE "homemade_orders" ADD COLUMN "review_hidden_at" TIMESTAMP(3);
