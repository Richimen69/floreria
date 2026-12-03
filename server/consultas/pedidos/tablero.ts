import 'server-only'
import { and, count, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm'
import { pedidoItems, pedidos } from '@/db/schema'
import { db } from '@/db'
import type { Rango } from '@/lib/periodos'

// Fecha de compra en hora de Acapulco
const fechaCompra = sql`(${pedidos.creadoEn} AT TIME ZONE 'America/Mexico_City')::date`

// Pedidos activos ahora mismo, por estado
export async function estadosActuales() {
  const [porEstado, [{ esperandoPago }]] = await Promise.all([
    db
      .select({ estado: pedidos.estadoTrabajo, total: count() })
      .from(pedidos)
      .where(and(eq(pedidos.estadoPago, 'pagado'), inArray(pedidos.estadoTrabajo, ['pendiente', 'proceso', 'en_ruta', 'reprogramacion'])))
      .groupBy(pedidos.estadoTrabajo),
    db
      .select({ esperandoPago: count() })
      .from(pedidos)
      .where(and(inArray(pedidos.estadoPago, ['pendiente', 'en_revision']), ne(pedidos.estadoTrabajo, 'cancelado'))),
  ])

  const conteo = Object.fromEntries(porEstado.map((f) => [f.estado, f.total])) as Record<string, number>
  return {
    esperandoPago,
    pendiente: conteo.pendiente ?? 0,
    proceso: conteo.proceso ?? 0,
    en_ruta: conteo.en_ruta ?? 0,
    reprogramacion: conteo.reprogramacion ?? 0,
  }
}

// Ventas del periodo (por fecha de compra)
export async function indicadoresVentas(r: Rango) {
  const [f] = await db
    .select({
      ventas: sql<number>`coalesce(sum(${pedidos.totalCentavos}) filter (where ${pedidos.estadoPago} = 'pagado'), 0)`.mapWith(Number),
      pagados: sql<number>`count(*) filter (where ${pedidos.estadoPago} = 'pagado')`.mapWith(Number),
      noPagados: sql<number>`count(*) filter (where ${pedidos.estadoPago} in ('vencido', 'rechazado'))`.mapWith(Number),
      ventasMp: sql<number>`coalesce(sum(${pedidos.totalCentavos}) filter (where ${pedidos.estadoPago} = 'pagado' and ${pedidos.metodoPago} = 'mercadopago'), 0)`.mapWith(Number),
      descuentos: sql<number>`coalesce(sum(${pedidos.descuentoCentavos}) filter (where ${pedidos.estadoPago} = 'pagado'), 0)`.mapWith(Number),
      comisiones: sql<number>`coalesce(sum(${pedidos.comisionCentavos}) filter (where ${pedidos.estadoPago} = 'pagado' and ${pedidos.estadoTrabajo} <> 'cancelado'), 0)`.mapWith(Number),
    })
    .from(pedidos)
    .where(sql`${fechaCompra} between ${r.inicio} and ${r.fin}`)

  const intentos = f.pagados + f.noPagados
  return {
    ...f,
    ticketPromedio: f.pagados ? Math.round(f.ventas / f.pagados) : 0,
    abandono: intentos ? f.noPagados / intentos : null,
    porcentajeMp: f.ventas ? f.ventasMp / f.ventas : null,
  }
}

// Entregas del periodo (por fecha de entrega)
export async function indicadoresEntregas(r: Rango) {
  const [f] = await db
    .select({
      entregados: sql<number>`count(*) filter (where ${pedidos.estadoTrabajo} = 'entregado')`.mapWith(Number),
      alPrimerIntento: sql<number>`count(*) filter (where ${pedidos.estadoTrabajo} = 'entregado' and ${pedidos.intentoFallidoEn} is null)`.mapWith(Number),
      intentosFallidos: sql<number>`count(*) filter (where ${pedidos.intentoFallidoEn} is not null)`.mapWith(Number),
      cancelados: sql<number>`count(*) filter (where ${pedidos.estadoTrabajo} = 'cancelado' and ${pedidos.estadoPago} in ('pagado', 'reembolsado'))`.mapWith(Number),
    })
    .from(pedidos)
    .where(sql`${pedidos.fechaEntrega} between ${r.inicio} and ${r.fin}`)

  return { ...f, primerIntento: f.entregados ? f.alPrimerIntento / f.entregados : null }
}

const pagadoEnRango = (r: Rango) => and(eq(pedidos.estadoPago, 'pagado'), sql`${fechaCompra} between ${r.inicio} and ${r.fin}`)

// Ventas cobradas por día, o por hora si el periodo es de un solo día
export async function ventasEnElTiempo(r: Rango) {
  const porHora = r.inicio === r.fin
  const grupo = porHora
    ? sql<string>`extract(hour from ${pedidos.creadoEn} AT TIME ZONE 'America/Mexico_City')::int::text`
    : sql<string>`${fechaCompra}::text`

  const filas = await db
    .select({ clave: grupo, total: sql<number>`sum(${pedidos.totalCentavos})`.mapWith(Number), pedidos: count() })
    .from(pedidos)
    .where(pagadoEnRango(r))
    .groupBy(grupo)

  const porClave = new Map(filas.map((f) => [f.clave, f]))

  if (porHora) {
    // De 8 a 22 h, que es cuando se compra; si hubo ventas fuera de ese rango, también aparecen
    const horas = new Set([...Array.from({ length: 15 }, (_, i) => i + 8), ...filas.map((f) => Number(f.clave))])
    return [...horas].sort((a, b) => a - b).map((h) => ({
      etiqueta: `${h}h`,
      total: porClave.get(String(h))?.total ?? 0,
      pedidos: porClave.get(String(h))?.pedidos ?? 0,
    }))
  }

  // Un renglón por día, aunque no haya ventas
  const dias: { etiqueta: string; total: number; pedidos: number }[] = []
  for (let d = new Date(`${r.inicio}T12:00:00Z`); d <= new Date(`${r.fin}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    const fecha = d.toISOString().slice(0, 10)
    dias.push({ etiqueta: String(d.getUTCDate()), total: porClave.get(fecha)?.total ?? 0, pedidos: porClave.get(fecha)?.pedidos ?? 0 })
  }
  return dias
}

// Franjas de entrega más pedidas (por fecha de entrega)
export async function franjasMasPedidas(r: Rango) {
  const franja = sql<string>`${pedidos.bloqueInicio} || '–' || ${pedidos.bloqueFin}`
  return db
    .select({ etiqueta: franja, valor: count() })
    .from(pedidos)
    .where(and(eq(pedidos.estadoPago, 'pagado'), sql`${pedidos.fechaEntrega} between ${r.inicio} and ${r.fin}`))
    .groupBy(franja)
    .orderBy(desc(count()))
}

// Productos con más piezas vendidas
export async function productosMasVendidos(r: Rango, limite = 5) {
  return db
    .select({
      etiqueta: sql<string>`max(${pedidoItems.nombre})`,
      valor: sql<number>`sum(${pedidoItems.cantidad})`.mapWith(Number),
      ventas: sql<number>`sum(${pedidoItems.subtotalCentavos})`.mapWith(Number),
    })
    .from(pedidoItems)
    .innerJoin(pedidos, eq(pedidoItems.pedidoId, pedidos.id))
    .where(pagadoEnRango(r))
    .groupBy(pedidoItems.productoId)
    .orderBy(desc(sql`sum(${pedidoItems.cantidad})`))
    .limit(limite)
}

// Colonias con más pedidos pagados
export async function coloniasConMasPedidos(r: Rango, limite = 5) {
  return db
    .select({ etiqueta: sql<string>`coalesce(${pedidos.coloniaNombre}, 'Sin colonia')`, valor: count() })
    .from(pedidos)
    .where(pagadoEnRango(r))
    .groupBy(pedidos.coloniaNombre)
    .orderBy(desc(count()))
    .limit(limite)
}

// Por qué no se entregó (por fecha de entrega)
export async function motivosNoEntrega(r: Rango) {
  return db
    .select({ motivo: pedidos.noEntregaMotivo, valor: count() })
    .from(pedidos)
    .where(and(isNotNull(pedidos.intentoFallidoEn), sql`${pedidos.fechaEntrega} between ${r.inicio} and ${r.fin}`))
    .groupBy(pedidos.noEntregaMotivo)
    .orderBy(desc(count()))
}

// Qué parte de las ventas viene de clientes que ya habían comprado antes
export async function clientesQueRegresan(r: Rango) {
  const [f] = await db
    .select({
      total: count(),
      recurrentes: sql<number>`count(*) filter (where exists (
        select 1 from pedidos anterior
        where anterior.usuario_id = pedidos.usuario_id
          and anterior.estado_pago = 'pagado'
          and anterior.creado_en < pedidos.creado_en
      ))`.mapWith(Number),
    })
    .from(pedidos)
    .where(pagadoEnRango(r))
  return { ...f, porcentaje: f.total ? f.recurrentes / f.total : null }
}