import { doublePrecision, index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { colonias } from './envios'

export const direccionesGuardadas = pgTable(
  'direcciones_guardadas',
  {
    id: serial('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }), // si se borra la cuenta, se borran sus direcciones
    alias: text('alias'), // "Casa de mamá", "Oficina"
    destinatarioNombre: text('destinatario_nombre').notNull(),
    destinatarioTelefono: text('destinatario_telefono').notNull(),
    coloniaId: integer('colonia_id')
      .notNull()
      .references(() => colonias.id, { onDelete: 'cascade' }),
    calle: text('calle').notNull(),
    referencias: text('referencias'),
    tipoLugar: text('tipo_lugar').notNull(),
    nombreLugar: text('nombre_lugar'),
    detalleLugar: text('detalle_lugar'),
    relacionLugar: text('relacion_lugar'),
    latitud: doublePrecision('latitud'),
    longitud: doublePrecision('longitud'),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    usadoEn: timestamp('usado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('direcciones_usuario_idx').on(t.usuarioId, t.usadoEn)],
)

export type DireccionGuardada = typeof direccionesGuardadas.$inferSelect