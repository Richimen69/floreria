import { sql } from 'drizzle-orm'
import { boolean, date, integer, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

export const codigosDescuento = pgTable(
  'codigos_descuento',
  {
    id: serial('id').primaryKey(),
    codigo: text('codigo').notNull(), // siempre en mayúsculas
    descripcion: text('descripcion'), // nota interna
    activo: boolean('activo').notNull().default(true),

    // Descuento para el cliente
    tipoDescuento: text('tipo_descuento').notNull().default('ninguno'), // 'ninguno' | 'porcentaje' | 'monto'
    valorDescuento: integer('valor_descuento').notNull().default(0), // % (1-100) o centavos
    montoMinimoCentavos: integer('monto_minimo_centavos'),
    desde: date('desde'),
    hasta: date('hasta'),
    usosMaximos: integer('usos_maximos'),
    unoPorCliente: boolean('uno_por_cliente').notNull().default(false),
    aplicaEnTemporada: boolean('aplica_en_temporada').notNull().default(true),

    // Comisión para quien recomienda (bellboy, concierge…)
    referenteNombre: text('referente_nombre'),
    referenteTelefono: text('referente_telefono'),
    referenteLugar: text('referente_lugar'), // hotel o lugar de trabajo
    tipoComision: text('tipo_comision').notNull().default('ninguna'), // 'ninguna' | 'porcentaje' | 'monto'
    valorComision: integer('valor_comision').notNull().default(0), // % (1-100) o centavos

    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (t) => [uniqueIndex('codigos_codigo_idx').on(t.codigo)],
)

export type CodigoDescuento = typeof codigosDescuento.$inferSelect