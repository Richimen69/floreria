CREATE TABLE "solicitudes_pago" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo_id" integer NOT NULL,
	"vendedor_id" text,
	"monto_centavos" integer NOT NULL,
	"fecha_pago" date NOT NULL,
	"estado" text DEFAULT 'solicitada' NOT NULL,
	"solicitada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"pagada_en" timestamp with time zone,
	"pagada_por" text,
	"nota" text
);
--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "solicitud_pago_id" integer;--> statement-breakpoint
ALTER TABLE "codigos_descuento" ADD COLUMN "vendedor_id" text;--> statement-breakpoint
ALTER TABLE "solicitudes_pago" ADD CONSTRAINT "solicitudes_pago_codigo_id_codigos_descuento_id_fk" FOREIGN KEY ("codigo_id") REFERENCES "public"."codigos_descuento"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_pago" ADD CONSTRAINT "solicitudes_pago_vendedor_id_user_id_fk" FOREIGN KEY ("vendedor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes_pago" ADD CONSTRAINT "solicitudes_pago_pagada_por_user_id_fk" FOREIGN KEY ("pagada_por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "solicitudes_pago_codigo_idx" ON "solicitudes_pago" USING btree ("codigo_id","solicitada_en");--> statement-breakpoint
CREATE INDEX "solicitudes_pago_fecha_idx" ON "solicitudes_pago" USING btree ("fecha_pago");--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_solicitud_pago_id_solicitudes_pago_id_fk" FOREIGN KEY ("solicitud_pago_id") REFERENCES "public"."solicitudes_pago"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "codigos_descuento" ADD CONSTRAINT "codigos_descuento_vendedor_id_user_id_fk" FOREIGN KEY ("vendedor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "codigos_vendedor_idx" ON "codigos_descuento" USING btree ("vendedor_id");