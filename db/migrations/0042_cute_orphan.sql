CREATE TABLE "movimientos_puntos" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" text NOT NULL,
	"pedido_id" integer,
	"tipo" text NOT NULL,
	"puntos" integer NOT NULL,
	"disponibles" integer DEFAULT 0 NOT NULL,
	"vence_en" date,
	"nota" text,
	"creado_por" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "cashback_activo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "cashback_porcentaje" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "puntos_uso_max_porcentaje" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "puntos_minimo" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "ajustes_sitio" ADD COLUMN "puntos_vigencia_meses" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "puntos_usados" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "puntos_por_ganar" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "puntos_acreditados_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pedidos" ADD COLUMN "puntos_devueltos_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "movimientos_puntos" ADD CONSTRAINT "movimientos_puntos_usuario_id_user_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_puntos" ADD CONSTRAINT "movimientos_puntos_pedido_id_pedidos_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."pedidos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos_puntos" ADD CONSTRAINT "movimientos_puntos_creado_por_user_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "movimientos_puntos_usuario_idx" ON "movimientos_puntos" USING btree ("usuario_id","creado_en");--> statement-breakpoint
CREATE INDEX "movimientos_puntos_vence_idx" ON "movimientos_puntos" USING btree ("usuario_id","vence_en");