import { sql } from 'drizzle-orm'
import { boolean, date, index, integer, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { user } from './auth'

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

    // Cuenta del vendedor en el sitio: le da acceso al portal de vendedor
    vendedorId: text('vendedor_id').references(() => user.id, { onDelete: 'set null' }),

    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (t) => [
    uniqueIndex('codigos_codigo_idx').on(t.codigo),
    uniqueIndex('codigos_vendedor_idx').on(t.vendedorId), // un código por vendedor
  ],
)

export type CodigoDescuento = typeof codigosDescuento.$inferSelect

// Solicitud de pago de comisiones que hace un vendedor; se paga el 15 o el fin de mes
export const solicitudesPago = pgTable(
  'solicitudes_pago',
  {
    id: serial('id').primaryKey(),
    codigoId: integer('codigo_id')
      .notNull()
      .references(() => codigosDescuento.id, { onDelete: 'restrict' }),
    vendedorId: text('vendedor_id').references(() => user.id, { onDelete: 'set null' }),
    montoCentavos: integer('monto_centavos').notNull(),
    fechaPago: date('fecha_pago', { mode: 'string' }).notNull(), // día de pago programado (15 o último del mes)
    estado: text('estado').notNull().default('solicitada'), // 'solicitada' | 'pagada'
    solicitadaEn: timestamp('solicitada_en', { withTimezone: true }).notNull().defaultNow(),
    pagadaEn: timestamp('pagada_en', { withTimezone: true }),
    pagadaPor: text('pagada_por').references(() => user.id, { onDelete: 'set null' }),
    nota: text('nota'), // por ejemplo: "Transferencia BBVA"
    // Comprobante del pago que adjunta la florería (bucket privado); el vendedor lo ve en su portal
    comprobanteKey: text('comprobante_key'),
    comprobanteTipo: text('comprobante_tipo'),
    comprobanteSubidoEn: timestamp('comprobante_subido_en', { withTimezone: true }),
  },
  (t) => [index('solicitudes_pago_codigo_idx').on(t.codigoId, t.solicitadaEn), index('solicitudes_pago_fecha_idx').on(t.fechaPago)],
)

export type SolicitudPago = typeof solicitudesPago.$inferSelect

// Datos bancarios donde el vendedor recibe sus comisiones (CLABE, tarjeta o ambas)
export const cuentasVendedor = pgTable('cuentas_vendedor', {
  vendedorId: text('vendedor_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  titular: text('titular').notNull(),
  banco: text('banco').notNull(),
  clabe: text('clabe'), // 18 dígitos
  tarjeta: text('tarjeta'), // 16 dígitos
  actualizadoEn: timestamp('actualizado_en', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => sql`now()`),
})

export type CuentaVendedor = typeof cuentasVendedor.$inferSelect
