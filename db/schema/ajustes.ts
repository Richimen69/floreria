import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const ajustesSitio = pgTable(
  "ajustes_sitio",
  {
    id: integer("id").primaryKey().default(1),
    correoAvisos: text('correo_avisos'),
    // Identidad
    nombre: text("nombre").notNull().default("Florería"),
    eslogan: text("eslogan"),
    logoUrl: text("logo_url"),
    colorPrimario: text("color_primario").notNull().default("#be185d"),
    colorAcento: text("color_acento").notNull().default("#6b8f71"),
    colorFondo: text("color_fondo").notNull().default("#faf7f5"),

    // Portada e información
    tituloPortada: text("titulo_portada"),
    textoPortada: text("texto_portada"),
    imagenPortadaUrl: text("imagen_portada_url"),
    imagenPortadaMovilUrl: text('imagen_portada_movil_url'),
    quienesSomos: text("quienes_somos"),

    // Pagos
    transferenciaActiva: boolean('transferencia_activa').notNull().default(false),
    banco: text('banco'),
    titularCuenta: text('titular_cuenta'),
    clabe: text('clabe'),
    plazoPagoMinutos: integer('plazo_pago_minutos').notNull().default(120), // aplica a transferencia y WhatsApp
    mercadoPagoActivo: boolean('mercado_pago_activo').notNull().default(false),
    whatsappPagoActivo: boolean('whatsapp_pago_activo').notNull().default(false), // "Acordar pago por WhatsApp"
    plazoWhatsappHoras: integer('plazo_whatsapp_horas').notNull().default(24),

    // Contacto
    whatsapp: text("whatsapp"),
    telefono: text("telefono"),
    email: text("email"),
    direccion: text("direccion"),
    mapaUrl: text("mapa_url"),
    horario: text("horario"),
    latitud: doublePrecision("latitud"),
    longitud: doublePrecision("longitud"),

    facturacionActiva: boolean('facturacion_activa').notNull().default(false),
    constanciaObligatoria: boolean('constancia_obligatoria').notNull().default(false),
    avisoFacturacion: text('aviso_facturacion'),
    pinRepartidoresHash: text('pin_repartidores_hash'),

    // Cashback: 1 punto = $1. Empieza apagado hasta que la dueña lo active
    cashbackActivo: boolean('cashback_activo').notNull().default(false),
    cashbackPorcentaje: integer('cashback_porcentaje').notNull().default(5), // % que se gana
    puntosUsoMaxPorcentaje: integer('puntos_uso_max_porcentaje').notNull().default(50), // % del pedido pagable con puntos
    puntosMinimo: integer('puntos_minimo').notNull().default(100), // saldo mínimo para poder usarlos
    puntosVigenciaMeses: integer('puntos_vigencia_meses').notNull().default(12),

    // Redes
    facebookUrl: text("facebook_url"),
    instagramUrl: text("instagram_url"),
    tiktokUrl: text("tiktok_url"),
    horizonteDias: integer("horizonte_dias").notNull().default(60),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (t) => [check("ajustes_una_sola_fila", sql`${t.id} = 1`)],
);

export type AjustesSitio = typeof ajustesSitio.$inferSelect;