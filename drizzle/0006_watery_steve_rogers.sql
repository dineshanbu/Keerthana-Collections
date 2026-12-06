ALTER TABLE "attribute_groups" ADD COLUMN "icon_name" text DEFAULT 'sparkles';--> statement-breakpoint
ALTER TABLE "attribute_groups" ADD COLUMN "selection_type" text DEFAULT 'single' NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "draft_config" jsonb;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "last_published_at" timestamp;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD COLUMN "show_in_product" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD COLUMN "show_in_filters" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD COLUMN "allowed_value_ids" jsonb;