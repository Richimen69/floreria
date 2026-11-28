ALTER TABLE "productos" ADD COLUMN "elige_diseno" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "productos" ADD COLUMN "nombres_disenos" jsonb DEFAULT '{}'::jsonb NOT NULL;