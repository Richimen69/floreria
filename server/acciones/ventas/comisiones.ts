'use server'

import { and, eq, gt, gte, isNull, lte, inArray } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { db } from '@/db'
import { pedidos } from '@/db/schema'
import { requireAdmin } from '@/lib/permisos'

// Marca como pagadas todas las comisiones "por pagar" de un código en un mes
export async function marcarComisionesPagadas(codigoId: number, mes: string) {
    await requireAdmin()
    if (!Number.isInteger(codigoId) || !/^\d{4}-\d{2}$/.test(mes)) return { ok: false, mensaje: 'Datos no válidos' }

    const [anio, numMes] = mes.split('-').map(Number)
    const ultimoDia = new Date(Date.UTC(anio, numMes, 0)).getUTCDate()

    const marcados = await db
        .update(pedidos)
        .set({ comisionPagadaEn: new Date() })
        .where(
            and(
                eq(pedidos.codigoId, codigoId),
                gte(pedidos.fechaEntrega, `${mes}-01`),
                lte(pedidos.fechaEntrega, `${mes}-${String(ultimoDia).padStart(2, '0')}`),
                gt(pedidos.comisionCentavos, 0),
                eq(pedidos.estadoPago, 'pagado'),
                eq(pedidos.estadoTrabajo, 'entregado'),
                isNull(pedidos.comisionPagadaEn),
            ),
        )
        .returning({ id: pedidos.id })

    updateTag('pedidos')
    return { ok: true, mensaje: `${marcados.length} comisión(es) marcada(s) como pagada(s)` }
}

// Marca como pagadas solo las comisiones de los pedidos elegidos
export async function marcarComisionesPagadasPorPedido(pedidoIds: number[]) {
    await requireAdmin()
    const ids = [...new Set(pedidoIds)].filter((id) => Number.isInteger(id))
    if (ids.length === 0) return { ok: false, mensaje: 'Selecciona al menos un pedido' }

    const marcados = await db
        .update(pedidos)
        .set({ comisionPagadaEn: new Date() })
        .where(
            and(
                inArray(pedidos.id, ids),
                gt(pedidos.comisionCentavos, 0),
                eq(pedidos.estadoPago, 'pagado'),
                eq(pedidos.estadoTrabajo, 'entregado'),
                isNull(pedidos.comisionPagadaEn),
            ),
        )
        .returning({ id: pedidos.id })

    updateTag('pedidos')
    return { ok: true, mensaje: `${marcados.length} comisión(es) marcada(s) como pagada(s)` }
}

// Por si se marcó una por error
export async function desmarcarComision(pedidoId: number) {
    await requireAdmin()
    if (!Number.isInteger(pedidoId)) return { ok: false, mensaje: 'Pedido no válido' }
    await db.update(pedidos).set({ comisionPagadaEn: null }).where(eq(pedidos.id, pedidoId))
    updateTag('pedidos')
    return { ok: true, mensaje: 'Comisión marcada como pendiente' }
}