ALTER TABLE "pedidos" ALTER COLUMN "estado_trabajo" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "pedidos" ALTER COLUMN "estado_trabajo" SET DEFAULT 'pendiente'::text;--> statement-breakpoint
DROP TYPE "public"."estado_trabajo";--> statement-breakpoint
CREATE TYPE "public"."estado_trabajo" AS ENUM('pendiente', 'proceso', 'en_ruta', 'reprogramacion', 'entregado', 'cancelado');--> statement-breakpoint
ALTER TABLE "pedidos" ALTER COLUMN "estado_trabajo" SET DEFAULT 'pendiente'::"public"."estado_trabajo";--> statement-breakpoint
ALTER TABLE "pedidos" ALTER COLUMN "estado_trabajo" SET DATA TYPE "public"."estado_trabajo" USING "estado_trabajo"::"public"."estado_trabajo";--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "pin_repartidores_hash" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "token_entrega" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "entregado_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "entrega_foto_key" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "entrega_recibio" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "no_entrega_motivo" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "no_entrega_nota" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "no_entrega_foto_key" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "intento_fallido_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "reprogramar_hasta" date;--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_token_entrega_unique" UNIQUE("token_entrega");