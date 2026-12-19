import 'server-only'
import { desc, eq, sql } from 'drizzle-orm'
import { connection } from 'next/server'
import { db } from '@/db'
import { codigosDescuento, cuentasVendedor, pedidos, solicitudesPago } from '@/db/schema'
import { estadoComision, motivoCancelacion } from '@/lib/comisiones'

// Todo lo que ve el vendedor en su portal: sin datos personales de los clientes
export async function resumenVendedor(codigoId: number) {
  await connection()

  const [filas, solicitudes] = await Promise.all([
    db
      .select({
        id: pedidos.id,
        folio: pedidos.folio,
        fechaEntrega: pedidos.fechaEntrega,
        estadoPago: pedidos.estadoPago,
        estadoTrabajo: pedidos.estadoTrabajo,
        totalCentavos: pedidos.totalCentavos,
        comisionCentavos: pedidos.comisionCentavos,
        comisionPagadaEn: pedidos.comisionPagadaEn,
        solicitudPagoId: pedidos.solicitudPagoId,
        motivoRechazo: pedidos.motivoRechazo,
        // Motivo que escribió la florería al cancelar (último evento de cancelación)
        notaCancelacion: sql<string | null>`(
          SELECT e.nota FROM pedido_eventos e
          WHERE e.pedido_id = pedidos.id AND e.tipo = 'cancelado'
          ORDER BY e.creado_en DESC LIMIT 1
        )`,
      })
      .from(pedidos)
      .where(eq(pedidos.codigoId, codigoId))
      .orderBy(desc(pedidos.fechaEntrega), desc(pedidos.id))
      .limit(200),
    db
      .select({
        id: solicitudesPago.id,
        montoCentavos: solicitudesPago.montoCentavos,
        fechaPago: solicitudesPago.fechaPago,
        estado: solicitudesPago.estado,
        solicitadaEn: solicitudesPago.solicitadaEn,
        pagadaEn: solicitudesPago.pagadaEn,
        nota: solicitudesPago.nota,
        comprobanteKey: solicitudesPago.comprobanteKey,
        comprobanteTipo: solicitudesPago.comprobanteTipo,
      })
      .from(solicitudesPago)
      .where(eq(solicitudesPago.codigoId, codigoId))
      .orderBy(desc(solicitudesPago.solicitadaEn))
      .limit(50),
  ])

  const lista = filas.map(({ motivoRechazo, notaCancelacion, ...p }) => {
    const estado = estadoComision(p)
    return {
      ...p,
      estadoComision: estado,
      motivoCancelacion: estado === 'cancelada' ? motivoCancelacion({ estadoPago: p.estadoPago, motivoRechazo, notaCancelacion }) : null,
    }
  })
  const suma = (estado: string) => lista.filter((p) => p.estadoComision === estado).reduce((s, p) => s + p.comisionCentavos, 0)

  return {
    pedidos: lista,
    solicitudes,
    saldo: {
      disponible: suma('disponible'),
      solicitada: suma('solicitada'),
      enProceso: suma('en_proceso'),
      pagada: suma('pagada'),
    },
  }
}

// Código ligado a una cuenta de vendedor (null si la cuenta no es de vendedor)
export async function codigoDeVendedor(usuarioId: string) {
  const [c] = await db
    .select({ id: codigosDescuento.id, codigo: codigosDescuento.codigo, activo: codigosDescuento.activo })
    .from(codigosDescuento)
    .where(eq(codigosDescuento.vendedorId, usuarioId))
    .limit(1)
  return c ?? null
}

// Datos bancarios del vendedor (null si aún no los captura)
export async function cuentaDeVendedor(usuarioId: string) {
  const [c] = await db
    .select({ titular: cuentasVendedor.titular, banco: cuentasVendedor.banco, clabe: cuentasVendedor.clabe, tarjeta: cuentasVendedor.tarjeta })
    .from(cuentasVendedor)
    .where(eq(cuentasVendedor.vendedorId, usuarioId))
    .limit(1)
  return c ?? null
}
