CREATE TABLE "announcement_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"template_key" text,
	"message" text NOT NULL,
	"icon_key" text DEFAULT 'sparkles',
	"link_url" text,
	"link_label" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"start_at" timestamp,
	"end_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "announcement_messages_template_key_unique" UNIQUE("template_key")
);
--> statement-breakpoint
CREATE TABLE "attribute_groups" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "attribute_groups_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "attribute_values" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_id" integer NOT NULL,
	"value" text NOT NULL,
	"slug" text NOT NULL,
	"color_hex" text,
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "category_attributes" (
	"id" serial PRIMARY KEY NOT NULL,
	"category_id" integer NOT NULL,
	"group_id" integer NOT NULL,
	"is_required" boolean DEFAULT false NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_attributes" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"group_id" integer NOT NULL,
	"value_id" integer,
	"value_text" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipping_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"free_shipping_enabled" boolean DEFAULT true NOT NULL,
	"free_shipping_threshold" numeric(12, 2) DEFAULT '2500.00' NOT NULL,
	"standard_shipping_charge" numeric(12, 2) DEFAULT '149.00' NOT NULL,
	"express_shipping_charge" numeric(12, 2) DEFAULT '99.00' NOT NULL,
	"same_day_shipping_charge" numeric(12, 2) DEFAULT '199.00' NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"estimated_delivery_text" text DEFAULT '4–6 business days across India' NOT NULL,
	"apply_threshold_after_discount" boolean DEFAULT true NOT NULL,
	"returns_enabled" boolean DEFAULT true NOT NULL,
	"return_period_days" integer DEFAULT 7 NOT NULL,
	"return_policy_summary" text DEFAULT 'Easy 7-day returns and exchanges on unworn sarees with original tags intact.' NOT NULL,
	"updated_by_email" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipping_zones" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"states_or_prefixes" text NOT NULL,
	"charge_override" numeric(12, 2),
	"free_shipping_available" boolean DEFAULT true NOT NULL,
	"estimated_days" text DEFAULT '4–6 business days' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "icon_name" text DEFAULT 'sparkles';--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "show_on_homepage" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "show_in_navigation" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "is_archived" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "seo_title" text;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "seo_description" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "free_shipping_applied" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "applied_shipping_threshold" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_rule_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "is_edited" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "attribute_values" ADD CONSTRAINT "attribute_values_group_id_attribute_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."attribute_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD CONSTRAINT "category_attributes_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_attributes" ADD CONSTRAINT "category_attributes_group_id_attribute_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."attribute_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_attributes" ADD CONSTRAINT "product_attributes_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_attributes" ADD CONSTRAINT "product_attributes_group_id_attribute_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."attribute_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_attributes" ADD CONSTRAINT "product_attributes_value_id_attribute_values_id_fk" FOREIGN KEY ("value_id") REFERENCES "public"."attribute_values"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_announcement_active_sort" ON "announcement_messages" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE INDEX "idx_attr_values_group_slug" ON "attribute_values" USING btree ("group_id","slug");--> statement-breakpoint
CREATE INDEX "idx_cat_attr_cid_gid" ON "category_attributes" USING btree ("category_id","group_id");--> statement-breakpoint
CREATE INDEX "idx_prod_attr_pid_gid" ON "product_attributes" USING btree ("product_id","group_id");--> statement-breakpoint
CREATE INDEX "idx_reviews_prod_user" ON "reviews" USING btree ("product_id","user_id");--> statement-breakpoint
CREATE INDEX "idx_reviews_prod_approved" ON "reviews" USING btree ("product_id","is_approved");