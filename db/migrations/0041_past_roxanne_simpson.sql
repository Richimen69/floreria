CREATE TABLE "cuentas_vendedor" (
	"vendedor_id" text PRIMARY KEY NOT NULL,
	"titular" text NOT NULL,
	"banco" text NOT NULL,
	"clabe" text,
	"tarjeta" text,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "solicitudes_pago" ADD COLUMN "comprobante_key" text;--> statement-breakpoint
ALTER TABLE "solicitudes_pago" ADD COLUMN "comprobante_tipo" text;--> statement-breakpoint
ALTER TABLE "solicitudes_pago" ADD COLUMN "comprobante_subido_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cuentas_vendedor" ADD CONSTRAINT "cuentas_vendedor_vendedor_id_user_id_fk" FOREIGN KEY ("vendedor_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;