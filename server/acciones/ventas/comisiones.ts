'use server'

import { randomUUID } from 'node:crypto'
import { and, eq, gt, gte, isNull, lte, inArray } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/db'
import { pedidos, solicitudesPago } from '@/db/schema'
import { requireAdmin } from '@/lib/permisos'
import { subirArchivoPrivadoR2 } from '@/lib/r2'
import { notificarPagoComision } from '@/server/notificaciones'

type Resultado = { ok: boolean; mensaje: string }

const TIPOS: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'application/pdf': 'pdf',
}
const MAXIMO = 5 * 1024 * 1024

// Revisa y sube el comprobante (si viene). Devuelve un error en texto o los datos guardados
async function subirComprobanteComision(archivo: FormDataEntryValue | null, solicitudId: number) {
    if (!(archivo instanceof File) || archivo.size === 0) return { datos: null }
    if (!TIPOS[archivo.type]) return { error: 'Sube una foto (JPG, PNG, WebP) o un PDF' }
    if (archivo.size > MAXIMO) return { error: 'El comprobante no debe pesar más de 5 MB' }
    const clave = `comprobantes-comisiones/${solicitudId}/${randomUUID()}.${TIPOS[archivo.type]}`
    await subirArchivoPrivadoR2(clave, Buffer.from(await archivo.arrayBuffer()), archivo.type)
    return { datos: { comprobanteKey: clave, comprobanteTipo: archivo.type, comprobanteSubidoEn: new Date() } }
}

// Marca como pagadas todas las comisiones "por pagar" de un código en un mes
// (las que ya están en una solicitud del vendedor se pagan desde la solicitud)
export async function marcarComisionesPagadas(codigoId: number, mes: string): Promise<Resultado> {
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
                isNull(pedidos.solicitudPagoId),
            ),
        )
        .returning({ id: pedidos.id })

    updateTag('pedidos')
    return { ok: true, mensaje: `${marcados.length} comisión(es) marcada(s) como pagada(s)` }
}

// Marca como pagadas solo las comisiones de los pedidos elegidos
export async function marcarComisionesPagadasPorPedido(pedidoIds: number[]): Promise<Resultado> {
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
                isNull(pedidos.solicitudPagoId),
            ),
        )
        .returning({ id: pedidos.id })

    updateTag('pedidos')
    return { ok: true, mensaje: `${marcados.length} comisión(es) marcada(s) como pagada(s)` }
}

// Por si se marcó una por error (solo las pagadas sin solicitud; las otras se deshacen desde la solicitud)
export async function desmarcarComision(pedidoId: number): Promise<Resultado> {
    await requireAdmin()
    if (!Number.isInteger(pedidoId)) return { ok: false, mensaje: 'Pedido no válido' }
    const filas = await db
        .update(pedidos)
        .set({ comisionPagadaEn: null })
        .where(and(eq(pedidos.id, pedidoId), isNull(pedidos.solicitudPagoId)))
        .returning({ id: pedidos.id })
    if (filas.length === 0) return { ok: false, mensaje: 'Esta comisión es parte de una solicitud; deshazla desde Solicitudes de pago' }
    updateTag('pedidos')
    return { ok: true, mensaje: 'Comisión marcada como pendiente' }
}

// ───────── Solicitudes de pago de los vendedores ─────────

// formData: nota (opcional, la ve el vendedor) y comprobante (opcional; se puede adjuntar después)
export async function marcarSolicitudPagada(id: number, formData: FormData): Promise<Resultado> {
    const sesion = await requireAdmin()
    if (!Number.isInteger(id)) return { ok: false, mensaje: 'Solicitud no válida' }
    const texto = String(formData.get('nota') ?? '').trim().slice(0, 200) || null
    const montoEsperado = Number(formData.get('montoCentavos'))

    // El vendedor pudo sumar comisiones mientras tenías la pantalla abierta
    const [actual] = await db.select({ monto: solicitudesPago.montoCentavos }).from(solicitudesPago).where(eq(solicitudesPago.id, id)).limit(1)
    if (!actual) return { ok: false, mensaje: 'La solicitud no existe' }
    if (actual.monto !== montoEsperado) {
        return { ok: false, mensaje: 'El vendedor sumó comisiones a esta solicitud y el monto cambió. Recarga la página y revisa el nuevo total.' }
    }

    const subida = await subirComprobanteComision(formData.get('comprobante'), id)
    if ('error' in subida) return { ok: false, mensaje: subida.error! }

    const ok = await db.transaction(async (tx) => {
        const filas = await tx
            .update(solicitudesPago)
            .set({ estado: 'pagada', pagadaEn: new Date(), pagadaPor: sesion.user.id, nota: texto, ...(subida.datos ?? {}) })
            .where(and(eq(solicitudesPago.id, id), eq(solicitudesPago.estado, 'solicitada'), eq(solicitudesPago.montoCentavos, montoEsperado)))
            .returning({ id: solicitudesPago.id })
        if (filas.length === 0) return false
        await tx.update(pedidos).set({ comisionPagadaEn: new Date() }).where(eq(pedidos.solicitudPagoId, id))
        return true
    })

    if (!ok) return { ok: false, mensaje: 'La solicitud cambió (ya estaba pagada o se le sumaron comisiones). Recarga la página.' }
    updateTag('pedidos')
    after(() => notificarPagoComision(id))
    return { ok: true, mensaje: 'Solicitud marcada como pagada; el vendedor ya la ve en su portal' }
}

// Por si se marcó pagada por error: vuelve a "solicitada"
export async function deshacerPagoSolicitud(id: number): Promise<Resultado> {
    await requireAdmin()
    if (!Number.isInteger(id)) return { ok: false, mensaje: 'Solicitud no válida' }

    const ok = await db.transaction(async (tx) => {
        const filas = await tx
            .update(solicitudesPago)
            .set({ estado: 'solicitada', pagadaEn: null, pagadaPor: null })
            .where(and(eq(solicitudesPago.id, id), eq(solicitudesPago.estado, 'pagada')))
            .returning({ id: solicitudesPago.id })
        if (filas.length === 0) return false
        await tx.update(pedidos).set({ comisionPagadaEn: null }).where(eq(pedidos.solicitudPagoId, id))
        return true
    })

    if (!ok) return { ok: false, mensaje: 'Esta solicitud no estaba pagada' }
    updateTag('pedidos')
    return { ok: true, mensaje: 'Pago deshecho; la solicitud vuelve a estar pendiente' }
}

// Adjunta (o reemplaza) el comprobante de una solicitud ya pagada
export async function adjuntarComprobanteSolicitud(id: number, formData: FormData): Promise<Resultado> {
    await requireAdmin()
    if (!Number.isInteger(id)) return { ok: false, mensaje: 'Solicitud no válida' }
    if (!(formData.get('comprobante') instanceof File)) return { ok: false, mensaje: 'Elige una imagen o PDF del comprobante' }

    const subida = await subirComprobanteComision(formData.get('comprobante'), id)
    if ('error' in subida) return { ok: false, mensaje: subida.error! }
    if (!subida.datos) return { ok: false, mensaje: 'Elige una imagen o PDF del comprobante' }

    const filas = await db
        .update(solicitudesPago)
        .set(subida.datos)
        .where(and(eq(solicitudesPago.id, id), eq(solicitudesPago.estado, 'pagada')))
        .returning({ id: solicitudesPago.id })
    if (filas.length === 0) return { ok: false, mensaje: 'Solo se adjunta comprobante a solicitudes pagadas' }

    updateTag('pedidos')
    return { ok: true, mensaje: 'Comprobante guardado; el vendedor ya lo ve en su portal' }
}
