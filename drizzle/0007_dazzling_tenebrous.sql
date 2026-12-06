ALTER TABLE "attribute_groups" ADD COLUMN "input_type" text DEFAULT 'chips' NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "banner_url" text;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "canvas_x" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "canvas_y" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "is_published" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD COLUMN "is_override" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD COLUMN "is_inherited_disabled" boolean DEFAULT false NOT NULL;