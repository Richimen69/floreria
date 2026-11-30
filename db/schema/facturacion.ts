import { index, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { user } from './auth'

export const datosFiscales = pgTable(
  'datos_fiscales',
  {
    id: serial('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    rfc: text('rfc').notNull(),
    razonSocial: text('razon_social').notNull(),
    cp: text('cp').notNull(),
    regimen: text('regimen').notNull(),
    uso: text('uso').notNull(),
    correo: text('correo').notNull(),
    constanciaKey: text('constancia_key'), // se reutiliza en la siguiente compra
    usadoEn: timestamp('usado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('datos_fiscales_usuario_rfc_idx').on(t.usuarioId, t.rfc), index('datos_fiscales_usuario_idx').on(t.usuarioId)],
)

export type DatosFiscales = typeof datosFiscales.$inferSelect