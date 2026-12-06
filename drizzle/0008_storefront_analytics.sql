CREATE TABLE IF NOT EXISTS "storefront_analytics_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"user_id" integer,
	"event_type" text NOT NULL,
	"entity_type" text,
	"entity_id" integer,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"path" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "storefront_analytics_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_storefront_analytics_created" ON "storefront_analytics_events" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_storefront_analytics_entity" ON "storefront_analytics_events" USING btree ("entity_type","entity_id","event_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_storefront_analytics_session" ON "storefront_analytics_events" USING btree ("session_id","event_type");
