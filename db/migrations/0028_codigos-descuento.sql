CREATE TABLE "codigos_descuento" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo" text NOT NULL,
	"descripcion" text,
	"activo" boolean DEFAULT true NOT NULL,
	"tipo_descuento" text DEFAULT 'ninguno' NOT NULL,
	"valor_descuento" integer DEFAULT 0 NOT NULL,
	"monto_minimo_centavos" integer,
	"desde" date,
	"hasta" date,
	"usos_maximos" integer,
	"uno_por_cliente" boolean DEFAULT false NOT NULL,
	"aplica_en_temporada" boolean DEFAULT true NOT NULL,
	"referente_nombre" text,
	"referente_telefono" text,
	"referente_lugar" text,
	"tipo_comision" text DEFAULT 'ninguna' NOT NULL,
	"valor_comision" integer DEFAULT 0 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "codigo_id" integer;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "codigo_texto" text;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "descuento_centavos" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "comision_centavos" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "comision_pagada_en" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "codigos_codigo_idx" ON "codigos_descuento" USING btree ("codigo");--> statement-breakpoint
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_codigo_id_codigos_descuento_id_fk" FOREIGN KEY ("codigo_id") REFERENCES "public"."codigos_descuento"("id") ON DELETE set null ON UPDATE no action;