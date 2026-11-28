CREATE TABLE "direcciones_guardadas" (
	"id" serial PRIMARY KEY NOT NULL,
	"usuario_id" text NOT NULL,
	"alias" text,
	"destinatario_nombre" text NOT NULL,
	"destinatario_telefono" text NOT NULL,
	"colonia_id" integer NOT NULL,
	"calle" text NOT NULL,
	"referencias" text,
	"tipo_lugar" text NOT NULL,
	"nombre_lugar" text,
	"detalle_lugar" text,
	"relacion_lugar" text,
	"latitud" double precision,
	"longitud" double precision,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"usado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "direcciones_guardadas" ADD CONSTRAINT "direcciones_guardadas_usuario_id_user_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direcciones_guardadas" ADD CONSTRAINT "direcciones_guardadas_colonia_id_colonias_id_fk" FOREIGN KEY ("colonia_id") REFERENCES "public"."colonias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "direcciones_usuario_idx" ON "direcciones_guardadas" USING btree ("usuario_id","usado_en");