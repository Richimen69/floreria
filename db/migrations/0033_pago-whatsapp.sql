ALTER TYPE "public"."metodo_pago" ADD VALUE 'whatsapp';--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "whatsapp_pago_activo" boolean DEFAULT false NOT NULL;