'use server'

import { and, asc, eq, gt, inArray, isNull, sql } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/db'
import { cuentasVendedor, pedidos, solicitudesPago } from '@/db/schema'
import { fechaLarga, hoyEnAcapulco } from '@/lib/fechas'
import { proximoDiaDePago } from '@/lib/comisiones'
import { clabeValida, soloDigitos, tarjetaValida } from '@/lib/cuentas-bancarias'
import { requireVendedor } from '@/lib/permisos'
import { notificarSolicitudPago } from '@/server/notificaciones'

// El vendedor pide que le paguen todas sus comisiones disponibles
export async function solicitarPago(): Promise<{ ok: boolean; mensaje: string }> {
  const { sesion, codigo } = await requireVendedor()

  // Sin datos bancarios no hay a dónde pagarle
  const [cuenta] = await db
    .select({ id: cuentasVendedor.vendedorId })
    .from(cuentasVendedor)
    .where(eq(cuentasVendedor.vendedorId, sesion.user.id))
    .limit(1)
  if (!cuenta) return { ok: false, mensaje: 'Primero captura tus datos para recibir pagos' }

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
    const ids = disponibles.map((p) => p.id)

    // Si ya tiene una solicitud sin pagar, lo nuevo se suma a esa: una sola transferencia por vendedor
    const [abierta] = await tx
      .select({ id: solicitudesPago.id, fechaPago: solicitudesPago.fechaPago })
      .from(solicitudesPago)
      .where(and(eq(solicitudesPago.codigoId, codigo.id), eq(solicitudesPago.estado, 'solicitada')))
      .orderBy(asc(solicitudesPago.solicitadaEn))
      .limit(1)
      .for('update')

    if (abierta) {
      await tx
        .update(solicitudesPago)
        .set({ montoCentavos: sql`${solicitudesPago.montoCentavos} + ${monto}` })
        .where(eq(solicitudesPago.id, abierta.id))
      await tx.update(pedidos).set({ solicitudPagoId: abierta.id }).where(inArray(pedidos.id, ids))
      return { id: abierta.id, fechaPago: abierta.fechaPago, sumada: true }
    }

    const [solicitud] = await tx
      .insert(solicitudesPago)
      .values({ codigoId: codigo.id, vendedorId: sesion.user.id, montoCentavos: monto, fechaPago })
      .returning({ id: solicitudesPago.id })
    await tx.update(pedidos).set({ solicitudPagoId: solicitud.id }).where(inArray(pedidos.id, ids))
    return { id: solicitud.id, fechaPago, sumada: false }
  })

  if (!resultado) return { ok: false, mensaje: 'No tienes comisiones disponibles para solicitar' }

  updateTag('pedidos')
  after(() => notificarSolicitudPago(resultado.id))
  return {
    ok: true,
    mensaje: resultado.sumada
      ? `Listo. Se sumó a tu solicitud pendiente; se te pagará todo junto el ${fechaLarga(resultado.fechaPago)}.`
      : `Listo. Se te pagará el ${fechaLarga(resultado.fechaPago)}.`,
  }
}

// El vendedor guarda (o cambia) los datos donde recibe sus comisiones
export async function guardarCuentaVendedor(formData: FormData): Promise<{ ok: boolean; mensaje: string }> {
  const { sesion } = await requireVendedor()

  const titular = String(formData.get('titular') ?? '').trim().slice(0, 100)
  const banco = String(formData.get('banco') ?? '').trim().slice(0, 60)
  const clabe = soloDigitos(String(formData.get('clabe') ?? '')) || null
  const tarjeta = soloDigitos(String(formData.get('tarjeta') ?? '')) || null

  if (titular.length < 3) return { ok: false, mensaje: 'Escribe el nombre del titular de la cuenta' }
  if (banco.length < 2) return { ok: false, mensaje: 'Escribe el banco' }
  if (!clabe && !tarjeta) return { ok: false, mensaje: 'Escribe tu CLABE, tu número de tarjeta o ambos' }
  if (clabe && !clabeValida(clabe)) return { ok: false, mensaje: 'La CLABE no es válida: revisa los 18 dígitos' }
  if (tarjeta && !tarjetaValida(tarjeta)) return { ok: false, mensaje: 'El número de tarjeta no es válido: revisa los 16 dígitos' }

  await db
    .insert(cuentasVendedor)
    .values({ vendedorId: sesion.user.id, titular, banco, clabe, tarjeta })
    .onConflictDoUpdate({ target: cuentasVendedor.vendedorId, set: { titular, banco, clabe, tarjeta } })

  return { ok: true, mensaje: 'Datos guardados' }
}
