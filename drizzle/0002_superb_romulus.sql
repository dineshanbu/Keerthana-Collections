ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_collection_id_collections_id_fk";--> statement-breakpoint
DROP TABLE IF EXISTS "collections" CASCADE;--> statement-breakpoint
ALTER TABLE "wishlist_items" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "session_token" text;--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN IF EXISTS "collection_id";--> statement-breakpoint
UPDATE "products" SET "category_id" = (SELECT "id" FROM "categories" WHERE "slug" = 'banarasi-silk' LIMIT 1) WHERE "category_id" IN (SELECT "id" FROM "categories" WHERE "slug" = 'bridal-edit');--> statement-breakpoint
DELETE FROM "categories" WHERE "slug" = 'bridal-edit';--> statement-breakpoint
DELETE FROM "banners" WHERE "cta_label" = 'View Bridal Edit';