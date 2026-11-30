'use server'

import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/db'
import { pedidos } from '@/db/schema'
import { requireAdmin } from '@/lib/permisos'
import { subirArchivoPrivadoR2 } from '@/lib/r2'
import { notificarFacturaEmitida } from '@/server/notificaciones'

const MAXIMO = 2 * 1024 * 1024 // 2 MB por archivo

async function leer(archivo: FormDataEntryValue | null) {
  if (!(archivo instanceof File) || archivo.size === 0) return null
  if (archivo.size > MAXIMO) throw new Error('Cada archivo debe pesar menos de 2 MB')
  return Buffer.from(await archivo.arrayBuffer())
}

export async function subirFactura(pedidoId: number, formData: FormData): Promise<{ ok: boolean; mensaje: string }> {
  await requireAdmin()
  if (!Number.isInteger(pedidoId)) return { ok: false, mensaje: 'Pedido no válido' }

  const [p] = await db
    .select({ requiereFactura: pedidos.requiereFactura, estadoPago: pedidos.estadoPago, folio: pedidos.folio })
    .from(pedidos)
    .where(eq(pedidos.id, pedidoId))
    .limit(1)
  if (!p?.requiereFactura) return { ok: false, mensaje: 'Este pedido no solicitó factura' }
  if (p.estadoPago !== 'pagado') return { ok: false, mensaje: 'Primero registra el pago del pedido' }

  let pdf: Buffer | null
  let xml: Buffer | null
  try {
    pdf = await leer(formData.get('pdf'))
    xml = await leer(formData.get('xml'))
  } catch (e) {
    return { ok: false, mensaje: (e as Error).message }
  }
  if (!pdf || !xml) return { ok: false, mensaje: 'Sube el PDF y el XML de la factura' }

  // Se revisa el contenido, no solo la extensión
  if (pdf.subarray(0, 4).toString() !== '%PDF') return { ok: false, mensaje: 'El primer archivo no es un PDF válido' }
  const textoXml = xml.toString('utf8', 0, 4000)
  if (!textoXml.includes('cfdi:Comprobante')) return { ok: false, mensaje: 'El XML no parece un CFDI; revisa que sea el archivo de la factura' }

  const base = `facturas/${pedidoId}/${randomUUID()}`
  await Promise.all([
    subirArchivoPrivadoR2(`${base}.pdf`, pdf, 'application/pdf'),
    subirArchivoPrivadoR2(`${base}.xml`, xml, 'application/xml'),
  ])

  await db
    .update(pedidos)
    .set({ facturaPdfKey: `${base}.pdf`, facturaXmlKey: `${base}.xml`, facturaEstado: 'emitida', facturaEmitidaEn: new Date() })
    .where(eq(pedidos.id, pedidoId))

  updateTag('pedidos')
  after(() => notificarFacturaEmitida(pedidoId))
  return { ok: true, mensaje: `Factura de ${p.folio} guardada y enviada al cliente` }
}