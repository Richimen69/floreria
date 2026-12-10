'use server'

import { randomUUID } from 'node:crypto'
import { and, eq, gt, sql } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/db'
import { pedidoEventos, pedidos } from '@/db/schema'
import { subirArchivoPrivadoR2 } from '@/lib/r2'
import { requireAdmin } from '@/lib/permisos'
import { notificarComprobanteSubido } from '@/server/notificaciones'

const TIPOS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}
const MAXIMO = 5 * 1024 * 1024

export async function subirComprobante(token: string, formData: FormData): Promise<{ ok: boolean; mensaje: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { ok: false, mensaje: 'Pedido no válido' }

  const archivo = formData.get('comprobante')
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, mensaje: 'Elige una imagen o PDF de tu comprobante' }
  if (!TIPOS[archivo.type]) return { ok: false, mensaje: 'Sube una foto (JPG, PNG, WebP) o un PDF' }
  if (archivo.size > MAXIMO) return { ok: false, mensaje: 'El archivo no debe pesar más de 5 MB' }

  const [pedido] = await db
    .select({ id: pedidos.id, estadoPago: pedidos.estadoPago, pagoVenceEn: pedidos.pagoVenceEn })
    .from(pedidos)
    .where(eq(pedidos.token, token))
    .limit(1)

  if (!pedido) return { ok: false, mensaje: 'Pedido no encontrado' }
  if (pedido.estadoPago !== 'pendiente') return { ok: false, mensaje: 'Este pedido ya no acepta comprobantes' }
  if (pedido.pagoVenceEn && pedido.pagoVenceEn < new Date()) return { ok: false, mensaje: 'El plazo para pagar ya venció' }

  const clave = `comprobantes/${pedido.id}/${randomUUID()}.${TIPOS[archivo.type]}`
  await subirArchivoPrivadoR2(clave, Buffer.from(await archivo.arrayBuffer()), archivo.type)

  const actualizado = await db.transaction(async (tx) => {
    const filas = await tx
      .update(pedidos)
      .set({ estadoPago: 'en_revision', comprobanteKey: clave, comprobanteTipo: archivo.type, comprobanteSubidoEn: new Date() })
      .where(and(eq(pedidos.id, pedido.id), eq(pedidos.estadoPago, 'pendiente'), gt(pedidos.pagoVenceEn, sql`now()`)))
      .returning({ id: pedidos.id })
    if (filas.length === 0) return false

    await tx.insert(pedidoEventos).values({
      pedidoId: pedido.id,
      tipo: 'pago',
      de: 'pendiente',
      a: 'en_revision',
      nota: 'Comprobante subido por el cliente',
    })
    return true
  })

  if (!actualizado) return { ok: false, mensaje: 'El plazo para pagar ya venció' }

  updateTag('pedidos')
  after(() => notificarComprobanteSubido(pedido.id)) // correo al cliente y a la florería
  return { ok: true, mensaje: 'Recibimos tu comprobante' }
}
// La florería adjunta un comprobante que recibió por otro medio (WhatsApp, en tienda).
// Solo se guarda como evidencia: no cambia el estado del pago.
export async function adjuntarComprobante(pedidoId: number, formData: FormData): Promise<{ ok: boolean; mensaje: string }> {
  const sesion = await requireAdmin()
  if (!Number.isInteger(pedidoId)) return { ok: false, mensaje: 'Pedido no válido' }

  const archivo = formData.get('comprobante')
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, mensaje: 'Elige una imagen o PDF del comprobante' }
  if (!TIPOS[archivo.type]) return { ok: false, mensaje: 'Sube una foto (JPG, PNG, WebP) o un PDF' }
  if (archivo.size > MAXIMO) return { ok: false, mensaje: 'El archivo no debe pesar más de 5 MB' }

  const [pedido] = await db
    .select({ id: pedidos.id, estadoPago: pedidos.estadoPago, metodoPago: pedidos.metodoPago, anterior: pedidos.comprobanteKey })
    .from(pedidos)
    .where(eq(pedidos.id, pedidoId))
    .limit(1)
  if (!pedido) return { ok: false, mensaje: 'Pedido no encontrado' }
  if (pedido.metodoPago === 'mercadopago') return { ok: false, mensaje: 'Los pagos con Mercado Pago no llevan comprobante' }

  const clave = `comprobantes/${pedido.id}/${randomUUID()}.${TIPOS[archivo.type]}`
  await subirArchivoPrivadoR2(clave, Buffer.from(await archivo.arrayBuffer()), archivo.type)

  await db.transaction(async (tx) => {
    await tx
      .update(pedidos)
      .set({ comprobanteKey: clave, comprobanteTipo: archivo.type, comprobanteSubidoEn: new Date() })
      .where(eq(pedidos.id, pedido.id))
    await tx.insert(pedidoEventos).values({
      pedidoId: pedido.id,
      tipo: 'pago',
      de: pedido.estadoPago,
      a: pedido.estadoPago,
      nota: pedido.anterior ? 'Comprobante reemplazado por la florería' : 'Comprobante adjuntado por la florería',
      usuarioId: sesion.user.id,
    })
  })

  updateTag('pedidos')
  return { ok: true, mensaje: 'Comprobante guardado' }
}
