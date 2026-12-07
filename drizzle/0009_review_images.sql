ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "image_urls" jsonb DEFAULT '[]'::jsonb NOT NULL;
