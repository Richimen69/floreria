import 'server-only'
import { and, count, eq, ne } from 'drizzle-orm'
import type { db } from '@/db'
import { codigosDescuento, pedidos } from '@/db/schema'
import { formatearPrecio } from '@/lib/utils'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Ejecutor = typeof db | Tx

export type ResultadoCodigo =
  | { ok: true; id: number; texto: string; descuentoCentavos: number; comisionCentavos: number }
  | { ok: false; mensaje: string }

type Entrada = {
  texto: string
  subtotalCentavos: number // productos, sin envío
  hoy: string // fecha de compra en Acapulco (YYYY-MM-DD)
  hayTemporada: boolean // si la fecha de entrega cae en una temporada
  usuarioId: string | null
}

export async function evaluarCodigo(ej: Ejecutor, e: Entrada): Promise<ResultadoCodigo> {
  const texto = e.texto.trim().toUpperCase()
  const [c] = await ej.select().from(codigosDescuento).where(eq(codigosDescuento.codigo, texto)).limit(1)

  if (!c || !c.activo) return { ok: false, mensaje: 'Este código no existe o ya no está activo' }
  if (c.desde && e.hoy < c.desde) return { ok: false, mensaje: 'Este código todavía no es válido' }
  if (c.hasta && e.hoy > c.hasta) return { ok: false, mensaje: 'Este código ya venció' }
  if (e.hayTemporada && !c.aplicaEnTemporada) return { ok: false, mensaje: 'Este código no aplica en fechas de temporada' }
  if (c.montoMinimoCentavos != null && e.subtotalCentavos < c.montoMinimoCentavos) {
    return { ok: false, mensaje: `La compra mínima para este código es de ${formatearPrecio(c.montoMinimoCentavos)}` }
  }

  // Usos: pedidos con este código que no se cancelaron (incluye los que esperan pago)
  if (c.usosMaximos != null) {
    const [{ usos }] = await ej
      .select({ usos: count() })
      .from(pedidos)
      .where(and(eq(pedidos.codigoId, c.id), ne(pedidos.estadoTrabajo, 'cancelado')))
    if (usos >= c.usosMaximos) return { ok: false, mensaje: 'Este código ya alcanzó su límite de usos' }
  }

  if (c.unoPorCliente) {
    if (!e.usuarioId) return { ok: false, mensaje: 'Inicia sesión para usar este código' }
    const [{ usos }] = await ej
      .select({ usos: count() })
      .from(pedidos)
      .where(and(eq(pedidos.codigoId, c.id), eq(pedidos.usuarioId, e.usuarioId), ne(pedidos.estadoTrabajo, 'cancelado')))
    if (usos > 0) return { ok: false, mensaje: 'Ya usaste este código en otra compra' }
  }

  const descuento =
    c.tipoDescuento === 'porcentaje'
      ? Math.round((e.subtotalCentavos * c.valorDescuento) / 100)
      : c.tipoDescuento === 'monto'
        ? Math.min(c.valorDescuento, e.subtotalCentavos) // nunca más que los productos
        : 0

  const base = e.subtotalCentavos - descuento
  const comision =
    c.tipoComision === 'porcentaje'
      ? Math.round((base * c.valorComision) / 100)
      : c.tipoComision === 'monto'
        ? c.valorComision
        : 0

  return { ok: true, id: c.id, texto: c.codigo, descuentoCentavos: descuento, comisionCentavos: comision }
}