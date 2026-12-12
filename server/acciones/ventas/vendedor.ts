'use server'

import { and, eq, gt, isNull, sql } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/db'
import { pedidos, solicitudesPago } from '@/db/schema'
import { fechaLarga, hoyEnAcapulco } from '@/lib/fechas'
import { proximoDiaDePago } from '@/lib/comisiones'
import { requireVendedor } from '@/lib/permisos'
import { notificarSolicitudPago } from '@/server/notificaciones'

// El vendedor pide que le paguen todas sus comisiones disponibles
export async function solicitarPago(): Promise<{ ok: boolean; mensaje: string }> {
  const { sesion, codigo } = await requireVendedor()
  const fechaPago = proximoDiaDePago(hoyEnAcapulco())

  const resultado = await db.transaction(async (tx) => {
    // Un vendedor a la vez: evita dos solicitudes con los mismos pedidos
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`solicitud|${codigo.id}`}))`)

    const disponibles = await tx
      .select({ id: pedidos.id, comision: pedidos.comisionCentavos })
      .from(pedidos)
      .where(
        and(
          eq(pedidos.codigoId, codigo.id),
          gt(pedidos.comisionCentavos, 0),
          eq(pedidos.estadoTrabajo, 'entregado'),
          eq(pedidos.estadoPago, 'pagado'),
          isNull(pedidos.comisionPagadaEn),
          isNull(pedidos.solicitudPagoId),
        ),
      )
      .for('update')
    if (disponibles.length === 0) return null

    const monto = disponibles.reduce((s, p) => s + p.comision, 0)
    const [solicitud] = await tx
      .insert(solicitudesPago)
      .values({ codigoId: codigo.id, vendedorId: sesion.user.id, montoCentavos: monto, fechaPago })
      .returning({ id: solicitudesPago.id })

    for (const p of disponibles) {
      await tx.update(pedidos).set({ solicitudPagoId: solicitud.id }).where(eq(pedidos.id, p.id))
    }
    return solicitud.id
  })

  if (!resultado) return { ok: false, mensaje: 'No tienes comisiones disponibles para solicitar' }

  updateTag('pedidos')
  after(() => notificarSolicitudPago(resultado))
  return { ok: true, mensaje: `Listo. Se te pagará el ${fechaLarga(fechaPago)}.` }
}
