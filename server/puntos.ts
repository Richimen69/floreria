import 'server-only'
import { and, asc, desc, eq, gt, gte, lt, sql } from 'drizzle-orm'
import { db } from '@/db'
import { movimientosPuntos, pedidos } from '@/db/schema'
import { hoyEnAcapulco } from '@/lib/fechas'
import { sumarMeses } from '@/lib/puntos'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export class ErrorPuntos extends Error {}

// Un cliente a la vez: evita que dos compras gasten los mismos puntos
async function candado(tx: Tx, usuarioId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`puntos|${usuarioId}`}))`)
}

// Registra como vencidos los puntos que pasaron su fecha
async function vencer(tx: Tx, usuarioId: string, hoy: string) {
  const caducados = await tx
    .select({ id: movimientosPuntos.id, disponibles: movimientosPuntos.disponibles, venceEn: movimientosPuntos.venceEn })
    .from(movimientosPuntos)
    .where(and(eq(movimientosPuntos.usuarioId, usuarioId), gt(movimientosPuntos.disponibles, 0), lt(movimientosPuntos.venceEn, hoy)))
    .for('update')
  for (const c of caducados) {
    await tx.update(movimientosPuntos).set({ disponibles: 0 }).where(eq(movimientosPuntos.id, c.id))
    await tx.insert(movimientosPuntos).values({
      usuarioId,
      tipo: 'vencido',
      puntos: -c.disponibles,
      nota: `Vencieron el ${c.venceEn}`,
    })
  }
}

// Saldo vigente del cliente (de paso registra los vencidos)
export async function saldoPuntos(usuarioId: string): Promise<number> {
  return db.transaction(async (tx) => saldoEnTx(tx, usuarioId))
}

export async function saldoEnTx(tx: Tx, usuarioId: string): Promise<number> {
  const hoy = hoyEnAcapulco()
  await candado(tx, usuarioId)
  await vencer(tx, usuarioId, hoy)
  const [{ saldo }] = await tx
    .select({ saldo: sql<number>`coalesce(sum(${movimientosPuntos.disponibles}), 0)`.mapWith(Number) })
    .from(movimientosPuntos)
    .where(and(eq(movimientosPuntos.usuarioId, usuarioId), gt(movimientosPuntos.disponibles, 0), gte(movimientosPuntos.venceEn, hoy)))
  return saldo
}

// Gasta puntos de las entradas más viejas primero. Lanza ErrorPuntos si no alcanzan.
async function descontar(tx: Tx, usuarioId: string, puntos: number, hoy: string) {
  const entradas = await tx
    .select({ id: movimientosPuntos.id, disponibles: movimientosPuntos.disponibles })
    .from(movimientosPuntos)
    .where(and(eq(movimientosPuntos.usuarioId, usuarioId), gt(movimientosPuntos.disponibles, 0), gte(movimientosPuntos.venceEn, hoy)))
    .orderBy(asc(movimientosPuntos.venceEn), asc(movimientosPuntos.id))
    .for('update')

  const saldo = entradas.reduce((s, e) => s + e.disponibles, 0)
  if (saldo < puntos) throw new ErrorPuntos(`Solo tiene ${saldo} puntos disponibles`)

  let falta = puntos
  for (const e of entradas) {
    if (falta === 0) break
    const toma = Math.min(falta, e.disponibles)
    await tx.update(movimientosPuntos).set({ disponibles: e.disponibles - toma }).where(eq(movimientosPuntos.id, e.id))
    falta -= toma
  }
}

// Usar puntos en un pedido (dentro de la transacción que crea o reactiva el pedido)
export async function usarPuntos(tx: Tx, usuarioId: string, puntos: number, pedidoId: number, nota?: string) {
  if (puntos <= 0) return
  const hoy = hoyEnAcapulco()
  await candado(tx, usuarioId)
  await vencer(tx, usuarioId, hoy)
  await descontar(tx, usuarioId, puntos, hoy)
  await tx.insert(movimientosPuntos).values({ usuarioId, pedidoId, tipo: 'usado', puntos: -puntos, nota: nota ?? null })
}

// Entrada de puntos (ganados al entregar, devueltos al cancelar, o ajuste a favor)
export async function abonarPuntos(
  tx: Tx,
  d: { usuarioId: string; puntos: number; tipo: 'ganado' | 'devuelto' | 'ajuste'; vigenciaMeses: number; pedidoId?: number; nota?: string; creadoPor?: string },
) {
  if (d.puntos <= 0) return
  await candado(tx, d.usuarioId)
  await tx.insert(movimientosPuntos).values({
    usuarioId: d.usuarioId,
    pedidoId: d.pedidoId ?? null,
    tipo: d.tipo,
    puntos: d.puntos,
    disponibles: d.puntos,
    venceEn: sumarMeses(hoyEnAcapulco(), d.vigenciaMeses),
    nota: d.nota ?? null,
    creadoPor: d.creadoPor ?? null,
  })
}

// Ajuste en contra (lo hace la florería): descuenta de las entradas más viejas
export async function quitarPuntos(tx: Tx, d: { usuarioId: string; puntos: number; nota: string; creadoPor: string }) {
  if (d.puntos <= 0) return
  const hoy = hoyEnAcapulco()
  await candado(tx, d.usuarioId)
  await vencer(tx, d.usuarioId, hoy)
  await descontar(tx, d.usuarioId, d.puntos, hoy)
  await tx.insert(movimientosPuntos).values({ usuarioId: d.usuarioId, tipo: 'ajuste', puntos: -d.puntos, nota: d.nota, creadoPor: d.creadoPor })
}

// Historial del cliente, del más reciente al más viejo
export async function movimientosDe(usuarioId: string, limite = 100) {
  return db
    .select({
      id: movimientosPuntos.id,
      tipo: movimientosPuntos.tipo,
      puntos: movimientosPuntos.puntos,
      disponibles: movimientosPuntos.disponibles,
      venceEn: movimientosPuntos.venceEn,
      nota: movimientosPuntos.nota,
      pedidoId: movimientosPuntos.pedidoId,
      creadoEn: movimientosPuntos.creadoEn,
    })
    .from(movimientosPuntos)
    .where(eq(movimientosPuntos.usuarioId, usuarioId))
    .orderBy(desc(movimientosPuntos.creadoEn), desc(movimientosPuntos.id))
    .limit(limite)
}

// ───────── Puntos ligados a un pedido ─────────

// Al entregarse: acredita los puntos que se le prometieron al comprar (una sola vez)
export async function acreditarPuntosDePedido(tx: Tx, pedidoId: number) {
  const [p] = await tx
    .select({
      usuarioId: pedidos.usuarioId,
      folio: pedidos.folio,
      puntos: pedidos.puntosPorGanar,
      acreditados: pedidos.puntosAcreditadosEn,
      estadoPago: pedidos.estadoPago,
      paraCliente: pedidos.creadoPorVendedor,
    })
    .from(pedidos)
    .where(eq(pedidos.id, pedidoId))
    .for('update')
  if (!p || !p.usuarioId || p.puntos <= 0 || p.acreditados || p.paraCliente || p.estadoPago !== 'pagado') return 0

  const { puntosVigenciaMeses } = await obtenerAjustes()
  await abonarPuntos(tx, { usuarioId: p.usuarioId, puntos: p.puntos, tipo: 'ganado', vigenciaMeses: puntosVigenciaMeses, pedidoId, nota: `Pedido ${p.folio}` })
  await tx.update(pedidos).set({ puntosAcreditadosEn: new Date() }).where(eq(pedidos.id, pedidoId))
  return p.puntos
}

// Al cancelarse, vencer o rechazarse: regresa los puntos que usó (una sola vez)
export async function devolverPuntosDePedido(tx: Tx, pedidoId: number) {
  const [p] = await tx
    .select({ usuarioId: pedidos.usuarioId, folio: pedidos.folio, puntos: pedidos.puntosUsados, devueltos: pedidos.puntosDevueltosEn })
    .from(pedidos)
    .where(eq(pedidos.id, pedidoId))
    .for('update')
  if (!p || !p.usuarioId || p.puntos <= 0 || p.devueltos) return 0

  const { puntosVigenciaMeses } = await obtenerAjustes()
  await abonarPuntos(tx, { usuarioId: p.usuarioId, puntos: p.puntos, tipo: 'devuelto', vigenciaMeses: puntosVigenciaMeses, pedidoId, nota: `Pedido ${p.folio} cancelado` })
  await tx.update(pedidos).set({ puntosDevueltosEn: new Date() }).where(eq(pedidos.id, pedidoId))
  return p.puntos
}

// Al reactivarse: vuelve a descontar los puntos que se le habían regresado. Lanza ErrorPuntos si ya no le alcanzan.
export async function recobrarPuntosDePedido(tx: Tx, pedidoId: number) {
  const [p] = await tx
    .select({ usuarioId: pedidos.usuarioId, folio: pedidos.folio, puntos: pedidos.puntosUsados, devueltos: pedidos.puntosDevueltosEn })
    .from(pedidos)
    .where(eq(pedidos.id, pedidoId))
    .for('update')
  if (!p || !p.usuarioId || p.puntos <= 0 || !p.devueltos) return 0

  await usarPuntos(tx, p.usuarioId, p.puntos, pedidoId, `Pedido ${p.folio} reactivado`)
  await tx.update(pedidos).set({ puntosDevueltosEn: null }).where(eq(pedidos.id, pedidoId))
  return p.puntos
}
