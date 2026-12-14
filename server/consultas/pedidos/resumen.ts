import 'server-only'
import { and, asc, count, eq, inArray, isNotNull, lte, ne, notInArray, sql } from 'drizzle-orm'
import { db } from '@/db'
import { insumos, pedidos, productos } from '@/db/schema'
import { sumarDias } from '@/lib/fechas'
import { PAGOS_INACTIVOS } from '@/lib/pedidos'

export async function indicadoresPedidos(hoy: string) {
  const manana = sumarDias(hoy, 1)

  // Varios conteos en una sola consulta
  const [fila] = await db
    .select({
      hoy: sql<number>`count(*) FILTER (WHERE ${pedidos.fechaEntrega} = ${hoy} AND ${pedidos.estadoTrabajo} <> 'cancelado')`.mapWith(Number),
      porEntregarHoy: sql<number>`count(*) FILTER (WHERE ${pedidos.fechaEntrega} = ${hoy} AND ${pedidos.estadoTrabajo} NOT IN ('entregado', 'cancelado'))`.mapWith(Number),
      manana: sql<number>`count(*) FILTER (WHERE ${pedidos.fechaEntrega} = ${manana} AND ${pedidos.estadoTrabajo} <> 'cancelado')`.mapWith(Number),
      pendientesPago: sql<number>`count(*) FILTER (WHERE ${pedidos.estadoPago} = 'pendiente' AND ${pedidos.fechaEntrega} >= ${hoy} AND ${pedidos.estadoTrabajo} <> 'cancelado')`.mapWith(Number),
      reembolsos: sql<number>`count(*) FILTER (WHERE ${pedidos.estadoTrabajo} = 'cancelado' AND ${pedidos.estadoPago} = 'pagado')`.mapWith(Number),
      cobradoHoy: sql<number>`coalesce(sum(${pedidos.totalCentavos}) FILTER (WHERE ${pedidos.fechaEntrega} = ${hoy} AND ${pedidos.estadoPago} = 'pagado'), 0)`.mapWith(Number),
      porRevisar: sql<number>`count(*) FILTER (WHERE ${pedidos.estadoPago} = 'en_revision')`.mapWith(Number),
      facturasPendientes: sql<number>`count(*) FILTER (WHERE ${pedidos.facturaEstado} = 'pendiente' AND ${pedidos.estadoPago} = 'pagado')`.mapWith(Number),
    })
    .from(pedidos)

  return fila
}

export async function alertasCatalogo() {
  const [[agotados], [sinExistencias], [insumosBajos]] = await Promise.all([
    db.select({ total: count() }).from(productos).where(and(eq(productos.activo, true), eq(productos.disponible, false))),
    db
      .select({ total: count() })
      .from(productos)
      .where(and(eq(productos.activo, true), eq(productos.controlarExistencias, true), lte(productos.existencias, 0))),
    db
      .select({ total: count() })
      .from(insumos)
      .where(and(eq(insumos.activo, true), isNotNull(insumos.minimo), sql`${insumos.existencia} <= ${insumos.minimo}`)),
  ])

  return { agotados: agotados.total, sinExistencias: sinExistencias.total, insumosBajos: insumosBajos.total }
}

export async function pagosMercadoPagoPorRevisar() {
  return db
    .select({ id: pedidos.id, folio: pedidos.folio })
    .from(pedidos)
    .where(eq(pedidos.pagoTardio, true))
    .orderBy(asc(pedidos.id))
}

// Pedidos que el repartidor no pudo entregar y esperan nueva fecha
export async function pedidosPorReprogramar(hoy: string) {
  const filas = await db
    .select({ id: pedidos.id, folio: pedidos.folio, hasta: pedidos.reprogramarHasta })
    .from(pedidos)
    .where(eq(pedidos.estadoTrabajo, 'reprogramacion'))
    .orderBy(asc(pedidos.reprogramarHasta))
  return filas.map((f) => ({ ...f, vencido: !f.hasta || f.hasta < hoy }))
}
// Filas del tablero de estados del Resumen, en el orden en que se muestran
export const FILAS_TABLERO = ['pendiente', 'pendiente_pago', 'proceso', 'en_ruta', 'reprogramacion', 'entregado'] as const
export type FilaTablero = (typeof FILAS_TABLERO)[number]

// Pedidos por estado para hoy, mañana y pasado mañana (por fecha de entrega).
// "Pendiente de pago" = espera pago o comprobante en revisión; "Pendiente" = ya pagado, sin empezar.
export async function tableroEstados(hoy: string) {
  const fechas = [hoy, sumarDias(hoy, 1), sumarDias(hoy, 2)]
  const clave = sql<string>`CASE WHEN ${pedidos.estadoPago} IN ('pendiente', 'en_revision') THEN 'pendiente_pago' ELSE ${pedidos.estadoTrabajo}::text END`

  const filas = await db
    .select({ fecha: pedidos.fechaEntrega, clave, total: count() })
    .from(pedidos)
    .where(
      and(
        inArray(pedidos.fechaEntrega, fechas),
        ne(pedidos.estadoTrabajo, 'cancelado'),
        notInArray(pedidos.estadoPago, PAGOS_INACTIVOS),
      ),
    )
    .groupBy(pedidos.fechaEntrega, clave)

  const conteos = Object.fromEntries(FILAS_TABLERO.map((f) => [f, [0, 0, 0]])) as Record<FilaTablero, number[]>
  for (const f of filas) {
    const i = fechas.indexOf(f.fecha)
    if (i >= 0 && f.clave in conteos) conteos[f.clave as FilaTablero][i] = f.total
  }
  return { fechas, conteos }
}

// Todos los pedidos de hoy y mañana, sin importar su estado (para el Resumen)
export async function pedidosHoyYManana(hoy: string) {
  const fechas = [hoy, sumarDias(hoy, 1)]
  return db
    .select({
      id: pedidos.id,
      folio: pedidos.folio,
      estadoPago: pedidos.estadoPago,
      estadoTrabajo: pedidos.estadoTrabajo,
      fechaEntrega: pedidos.fechaEntrega,
      bloqueInicio: pedidos.bloqueInicio,
      bloqueFin: pedidos.bloqueFin,
      destinatarioNombre: pedidos.destinatarioNombre,
      coloniaNombre: pedidos.coloniaNombre,
      productos: sql<string>`coalesce((
        SELECT string_agg(pi.cantidad || ' × ' || pi.nombre, ', ' ORDER BY pi.id)
        FROM pedido_items pi WHERE pi.pedido_id = pedidos.id
      ), '')`,
    })
    .from(pedidos)
    .where(inArray(pedidos.fechaEntrega, fechas))
    .orderBy(asc(pedidos.fechaEntrega), asc(pedidos.bloqueInicio), asc(pedidos.creadoEn))
}
