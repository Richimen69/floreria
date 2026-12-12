import 'server-only'
import { cacheTag } from 'next/cache'
import { asc, eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import { codigosDescuento, user } from '@/db/schema'

export async function listarCodigos() {
  'use cache'
  cacheTag('codigos', 'pedidos')
  return db
    .select({
      codigo: codigosDescuento,
      // Usos: pedidos con este código que no se cancelaron
      usos: sql<number>`(
        SELECT count(*) FROM pedidos
        WHERE pedidos.codigo_id = codigos_descuento.id AND pedidos.estado_trabajo <> 'cancelado'
      )`.mapWith(Number),
    })
    .from(codigosDescuento)
    .orderBy(asc(codigosDescuento.codigo))
}

export async function obtenerCodigo(id: number) {
  'use cache'
  cacheTag('codigos')
  const [fila] = await db
    .select({ codigo: codigosDescuento, vendedorCorreo: user.email })
    .from(codigosDescuento)
    .leftJoin(user, eq(codigosDescuento.vendedorId, user.id))
    .where(eq(codigosDescuento.id, id))
    .limit(1)
  return fila ? { ...fila.codigo, vendedorCorreo: fila.vendedorCorreo } : null
}
