CREATE TABLE "datos_fiscales" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" text NOT NULL,
	"rfc" text NOT NULL,
	"razon_social" text NOT NULL,
	"cp" text NOT NULL,
	"regimen" text NOT NULL,
	"uso" text NOT NULL,
	"correo" text NOT NULL,
	"constancia_key" text,
	"usado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "facturacion_activa" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "constancia_obligatoria" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "aviso_facturacion" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "requiere_factura" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_rfc" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_razon_social" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_cp" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_regimen" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_uso" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_correo" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_constancia_key" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_estado" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_emitida_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_pdf_key" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "factura_xml_key" text;--> statement-breakpoint
ALTER TABLE "datos_fiscales" ADD CONSTRAINT "datos_fiscales_usuario_id_user_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "datos_fiscales_usuario_rfc_idx" ON "datos_fiscales" USING btree ("usuario_id","rfc");--> statement-breakpoint
CREATE INDEX "datos_fiscales_usuario_idx" ON "datos_fiscales" USING btree ("usuario_id");