CREATE TABLE "articles" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"excerpt" text,
	"content" text NOT NULL,
	"featured_image_url" text,
	"category" text DEFAULT 'News & Stories' NOT NULL,
	"cta_label" text,
	"cta_url" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"published_at" timestamp,
	"author_name" text DEFAULT 'Aarini Editorial Desk',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "articles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "notification_campaigns" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"short_message" text NOT NULL,
	"detailed_content" text,
	"category" text DEFAULT 'general_announcement' NOT NULL,
	"priority" text DEFAULT 'normal' NOT NULL,
	"image_url" text,
	"icon_key" text,
	"cta_label" text,
	"destination_url" text,
	"audience_type" text DEFAULT 'all' NOT NULL,
	"target_config" jsonb,
	"display_popup" boolean DEFAULT false NOT NULL,
	"scheduled_at" timestamp,
	"published_at" timestamp,
	"expires_at" timestamp,
	"status" text DEFAULT 'draft' NOT NULL,
	"recipient_count" integer DEFAULT 0 NOT NULL,
	"created_by_email" text,
	"created_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_popup_dismissals" (
	"id" serial PRIMARY KEY NOT NULL,
	"campaign_id" integer NOT NULL,
	"user_id" integer,
	"session_token" text,
	"dont_show_again" boolean DEFAULT false NOT NULL,
	"dismissed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_alerts" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"notified_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD COLUMN "announcement_popups" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD COLUMN "account_security_alerts" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_templates" ADD COLUMN "category" text DEFAULT 'order_updates' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "campaign_id" integer;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "category" text DEFAULT 'general' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "priority" text DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "detailed_content" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "entity_type" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "entity_id" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "destination_url" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "icon_key" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "cta_label" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "dedup_key" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "read_at" timestamp;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "dismissed_at" timestamp;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "notification_campaigns" ADD CONSTRAINT "notification_campaigns_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_popup_dismissals" ADD CONSTRAINT "notification_popup_dismissals_campaign_id_notification_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."notification_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_popup_dismissals" ADD CONSTRAINT "notification_popup_dismissals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_alerts" ADD CONSTRAINT "stock_alerts_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_alerts" ADD CONSTRAINT "stock_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_articles_status_pub" ON "articles" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "idx_notif_campaigns_status_sched" ON "notification_campaigns" USING btree ("status","scheduled_at");--> statement-breakpoint
CREATE INDEX "idx_notif_campaigns_popup" ON "notification_campaigns" USING btree ("display_popup","status","expires_at");--> statement-breakpoint
CREATE INDEX "idx_popup_dismiss_user" ON "notification_popup_dismissals" USING btree ("user_id","campaign_id");--> statement-breakpoint
CREATE INDEX "idx_popup_dismiss_session" ON "notification_popup_dismissals" USING btree ("session_token","campaign_id");--> statement-breakpoint
CREATE INDEX "idx_stock_alerts_prod_notified" ON "stock_alerts" USING btree ("product_id","notified_at");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_campaign_id_notification_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."notification_campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_notifications_user_audience_created" ON "notifications" USING btree ("user_id","audience","created_at");--> statement-breakpoint
CREATE INDEX "idx_notifications_user_read" ON "notifications" USING btree ("user_id","is_read","dismissed_at");--> statement-breakpoint
CREATE INDEX "idx_notifications_dedup" ON "notifications" USING btree ("user_id","dedup_key");