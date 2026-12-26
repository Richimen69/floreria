import { date, index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { pedidos } from './pedidos'

// Movimientos de puntos (cashback). 1 punto = $1.
// Entradas (ganado, devuelto, ajuste +): puntos > 0, con fecha de vencimiento y lo que queda sin usar en `disponibles`.
// Salidas (usado, vencido, ajuste −): puntos < 0; se descuentan de las entradas más viejas primero.
export const movimientosPuntos = pgTable(
  'movimientos_puntos',
  {
    id: serial('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    pedidoId: integer('pedido_id').references(() => pedidos.id, { onDelete: 'set null' }),
    tipo: text('tipo').notNull(), // 'ganado' | 'usado' | 'devuelto' | 'vencido' | 'ajuste'
    puntos: integer('puntos').notNull(),
    disponibles: integer('disponibles').notNull().default(0), // solo en entradas: lo que aún se puede usar
    venceEn: date('vence_en', { mode: 'string' }), // solo en entradas
    nota: text('nota'),
    creadoPor: text('creado_por').references(() => user.id, { onDelete: 'set null' }), // admin, en ajustes manuales
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('movimientos_puntos_usuario_idx').on(t.usuarioId, t.creadoEn),
    index('movimientos_puntos_vence_idx').on(t.usuarioId, t.venceEn),
  ],
)

export type MovimientoPuntos = typeof movimientosPuntos.$inferSelect
