'use server'

import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { after } from 'next/server'
import sharp from 'sharp'
import { db } from '@/db'
import { pedidoEventos, pedidos } from '@/db/schema'
import { DIAS_PARA_REPROGRAMAR, MOTIVOS_NO_ENTREGA, PARENTESCOS_ENTREGA, pinCorrecto } from '@/lib/entregas'
import { sumarDias } from '@/lib/fechas'
import { revisarCambio } from '@/lib/pedidos'
import { requireAdmin } from '@/lib/permisos'
import { subirArchivoPrivadoR2 } from '@/lib/r2'
import { COOKIE_REPARTIDOR, DURACION_SESION_MS, crearSesionRepartidor, sesionRepartidorValida } from '@/lib/sesion-repartidor'
import { ahoraEnAcapulco } from '@/server/calendario'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { notificarAvanceTrabajo, notificarNoEntregado } from '@/server/notificaciones'
import { acreditarPuntosDePedido } from '@/server/puntos'

type Resultado = { ok: boolean; mensaje: string }
const esToken = (t: string) => /^[0-9a-f-]{36}$/i.test(t)

// ───────── Intentos de PIN: máximo 5 cada 15 minutos por dirección IP ─────────
const intentos = new Map<string, { fallos: number; hasta: number }>()

async function ipVisitante() {
    const h = await headers()
    return h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'desconocida'
}

export async function entrarRepartidor(pin: string): Promise<Resultado> {
    const ip = await ipVisitante()
    const registro = intentos.get(ip)
    if (registro && registro.fallos >= 5 && registro.hasta > Date.now()) {
        return { ok: false, mensaje: 'Demasiados intentos. Espera 15 minutos.' }
    }

    const ajustes = await obtenerAjustes()
    if (!ajustes.pinRepartidoresHash) return { ok: false, mensaje: 'La florería aún no configura el PIN de repartidores.' }

    if (!/^\d{4,6}$/.test(pin) || !pinCorrecto(pin, ajustes.pinRepartidoresHash)) {
        const fallos = (registro && registro.hasta > Date.now() ? registro.fallos : 0) + 1
        intentos.set(ip, { fallos, hasta: Date.now() + 15 * 60_000 })
        return { ok: false, mensaje: 'PIN incorrecto' }
    }

    intentos.delete(ip)
    const almacen = await cookies()
    almacen.set(COOKIE_REPARTIDOR, crearSesionRepartidor(ajustes.pinRepartidoresHash), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/entrega',
        maxAge: DURACION_SESION_MS / 1000,
    })
    return { ok: true, mensaje: 'Listo' }
}

async function autorizado() {
    const [almacen, ajustes] = await Promise.all([cookies(), obtenerAjustes()])
    return sesionRepartidorValida(almacen.get(COOKIE_REPARTIDOR)?.value, ajustes.pinRepartidoresHash)
}

// Convierte la foto a WebP, gira según el celular y la reduce
async function procesarFoto(archivo: FormDataEntryValue | null, carpeta: string, pedidoId: number) {
    if (!(archivo instanceof File) || archivo.size === 0) return null
    if (archivo.size > 5 * 1024 * 1024) throw new Error('La foto es muy pesada')
    const buffer = await sharp(Buffer.from(await archivo.arrayBuffer()))
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 75 })
        .toBuffer()
    const clave = `${carpeta}/${pedidoId}/${randomUUID()}.webp`
    await subirArchivoPrivadoR2(clave, buffer, 'image/webp')
    return clave
}

async function pedidoPorToken(token: string) {
    const [p] = await db
        .select({ id: pedidos.id, estadoTrabajo: pedidos.estadoTrabajo, estadoPago: pedidos.estadoPago })
        .from(pedidos)
        .where(eq(pedidos.tokenEntrega, token))
        .limit(1)
    return p ?? null
}

// ───────── Entregado ─────────
export async function registrarEntrega(token: string, formData: FormData): Promise<Resultado> {
    if (!esToken(token)) return { ok: false, mensaje: 'Código no válido' }
    if (!(await autorizado())) return { ok: false, mensaje: 'Tu sesión venció. Vuelve a escribir el PIN.' }

    const p = await pedidoPorToken(token)
    if (!p) return { ok: false, mensaje: 'Pedido no encontrado' }
    if (p.estadoPago !== 'pagado' || !['proceso', 'en_ruta'].includes(p.estadoTrabajo)) {
        return { ok: false, mensaje: 'Este pedido no está listo para registrarse como entregado' }
    }

    // Quién recibió y su parentesco son obligatorios; las notas, opcionales (las ve el cliente)
    const recibio = String(formData.get('recibio') ?? '').trim().slice(0, 80)
    if (recibio.length < 2) return { ok: false, mensaje: 'Escribe el nombre de quien recibió' }
    const parentesco = String(formData.get('parentesco') ?? '')
    if (!(parentesco in PARENTESCOS_ENTREGA)) return { ok: false, mensaje: 'Elige quién recibió' }
    const notaEntrega = String(formData.get('notaEntrega') ?? '').trim().slice(0, 300) || null

    let foto: string | null
    try {
        foto = await procesarFoto(formData.get('foto'), 'entregas', p.id)
    } catch {
        return { ok: false, mensaje: 'No se pudo procesar la foto. Intenta tomarla de nuevo.' }
    }
    if (!foto) return { ok: false, mensaje: 'Toma la foto de la entrega' }

    const actualizado = await db.transaction(async (tx) => {
        const [actual] = await tx.select({ estado: pedidos.estadoTrabajo }).from(pedidos).where(eq(pedidos.id, p.id)).for('update')
        if (!actual || !['proceso', 'en_ruta'].includes(actual.estado)) return false

        await tx
            .update(pedidos)
            .set({
                estadoTrabajo: 'entregado',
                entregadoEn: new Date(),
                entregaFotoKey: foto,
                entregaRecibio: recibio,
                entregaParentesco: parentesco,
                entregaNota: notaEntrega,
            })
            .where(eq(pedidos.id, p.id))
        await tx.insert(pedidoEventos).values({
            pedidoId: p.id,
            tipo: 'trabajo',
            de: actual.estado,
            a: 'entregado',
            nota: `Registrado por el repartidor · recibió ${recibio} (${PARENTESCOS_ENTREGA[parentesco]})${notaEntrega ? ` · ${notaEntrega}` : ''}`,
        })
        await acreditarPuntosDePedido(tx, p.id) // cashback: se gana al entregar
        return true
    })

    if (!actualizado) return { ok: false, mensaje: 'Este pedido ya se había registrado' }
    updateTag('pedidos')
    after(() => notificarAvanceTrabajo(p.id, 'entregado'))
    return { ok: true, mensaje: '¡Entrega registrada!' }
}

// ───────── No entregado ─────────
export async function registrarNoEntrega(token: string, formData: FormData): Promise<Resultado> {
    if (!esToken(token)) return { ok: false, mensaje: 'Código no válido' }
    if (!(await autorizado())) return { ok: false, mensaje: 'Tu sesión venció. Vuelve a escribir el PIN.' }

    const p = await pedidoPorToken(token)
    if (!p) return { ok: false, mensaje: 'Pedido no encontrado' }
    if (!['proceso', 'en_ruta'].includes(p.estadoTrabajo)) {
        return { ok: false, mensaje: 'Este pedido no está en ruta' }
    }

    const motivo = String(formData.get('motivo') ?? '')
    if (!(motivo in MOTIVOS_NO_ENTREGA)) return { ok: false, mensaje: 'Elige el motivo' }
    const nota = String(formData.get('nota') ?? '').trim().slice(0, 300) || null
    if (motivo === 'otro' && !nota) return { ok: false, mensaje: 'Escribe qué pasó' }

    let foto: string | null
    try {
        foto = await procesarFoto(formData.get('foto'), 'no-entregas', p.id)
    } catch {
        return { ok: false, mensaje: 'No se pudo procesar la foto' }
    }

    const ahora = await ahoraEnAcapulco()
    const actualizado = await db.transaction(async (tx) => {
        const [actual] = await tx.select({ estado: pedidos.estadoTrabajo }).from(pedidos).where(eq(pedidos.id, p.id)).for('update')
        if (!actual || !['proceso', 'en_ruta'].includes(actual.estado)) return false

        await tx
            .update(pedidos)
            .set({
                estadoTrabajo: 'reprogramacion',
                noEntregaMotivo: motivo,
                noEntregaNota: nota,
                noEntregaFotoKey: foto,
                intentoFallidoEn: new Date(),
                reprogramarHasta: sumarDias(ahora.fecha, DIAS_PARA_REPROGRAMAR),
            })
            .where(eq(pedidos.id, p.id))
        await tx.insert(pedidoEventos).values({
            pedidoId: p.id,
            tipo: 'trabajo',
            de: actual.estado,
            a: 'reprogramacion',
            nota: `No entregado: ${MOTIVOS_NO_ENTREGA[motivo]}${nota ? ` · ${nota}` : ''}`,
        })
        return true
    })

    if (!actualizado) return { ok: false, mensaje: 'Este pedido ya se había registrado' }
    updateTag('pedidos')
    after(() => notificarNoEntregado(p.id))
    return { ok: true, mensaje: 'Registrado como no entregado' }
}
// ───────── Desde el panel: registrar la entrega o corregir sus datos ─────────
// Pide lo mismo que al repartidor (quién recibió y parentesco); aquí la foto es opcional.
// Si el pedido ya está entregado, solo corrige los datos y no vuelve a avisar al cliente.
export async function guardarEntregaAdmin(id: number, formData: FormData): Promise<Resultado> {
    const sesion = await requireAdmin()
    if (!Number.isInteger(id)) return { ok: false, mensaje: 'Pedido no válido' }

    const recibio = String(formData.get('recibio') ?? '').trim().slice(0, 80)
    if (recibio.length < 2) return { ok: false, mensaje: 'Escribe el nombre de quien recibió' }
    const parentesco = String(formData.get('parentesco') ?? '')
    if (!(parentesco in PARENTESCOS_ENTREGA)) return { ok: false, mensaje: 'Elige quién recibió' }
    const notaEntrega = String(formData.get('notaEntrega') ?? '').trim().slice(0, 300) || null

    let foto: string | null
    try {
        foto = await procesarFoto(formData.get('foto'), 'entregas', id)
    } catch {
        return { ok: false, mensaje: 'No se pudo procesar la foto. Intenta con otra.' }
    }

    const resumen = `recibió ${recibio} (${PARENTESCOS_ENTREGA[parentesco]})${notaEntrega ? ` · ${notaEntrega}` : ''}`

    const resultado = await db.transaction(async (tx): Promise<Resultado & { nuevo?: boolean }> => {
        const [actual] = await tx
            .select({ estadoTrabajo: pedidos.estadoTrabajo, estadoPago: pedidos.estadoPago })
            .from(pedidos)
            .where(eq(pedidos.id, id))
            .for('update')
        if (!actual) return { ok: false, mensaje: 'El pedido no existe' }

        // Corrección de una entrega ya registrada (la foto solo se cambia si se sube otra)
        if (actual.estadoTrabajo === 'entregado') {
            await tx
                .update(pedidos)
                .set({
                    entregaRecibio: recibio,
                    entregaParentesco: parentesco,
                    entregaNota: notaEntrega,
                    ...(foto ? { entregaFotoKey: foto } : {}),
                })
                .where(eq(pedidos.id, id))
            await tx.insert(pedidoEventos).values({
                pedidoId: id,
                tipo: 'trabajo',
                de: 'entregado',
                a: 'entregado',
                nota: `Datos de entrega corregidos desde el panel · ${resumen}${foto ? ' · foto nueva' : ''}`,
                usuarioId: sesion.user.id,
            })
            return { ok: true, mensaje: 'Datos de entrega corregidos' }
        }

        const motivo = revisarCambio(actual, 'trabajo', 'entregado')
        if (motivo) return { ok: false, mensaje: motivo }

        await tx
            .update(pedidos)
            .set({
                estadoTrabajo: 'entregado',
                entregadoEn: new Date(),
                entregaFotoKey: foto,
                entregaRecibio: recibio,
                entregaParentesco: parentesco,
                entregaNota: notaEntrega,
            })
            .where(eq(pedidos.id, id))
        await tx.insert(pedidoEventos).values({
            pedidoId: id,
            tipo: 'trabajo',
            de: actual.estadoTrabajo,
            a: 'entregado',
            nota: `Registrado desde el panel · ${resumen}${foto ? '' : ' · sin foto'}`,
            usuarioId: sesion.user.id,
        })
        await acreditarPuntosDePedido(tx, id) // cashback: se gana al entregar
        return { ok: true, mensaje: 'Pedido marcado como entregado', nuevo: true }
    })

    if (resultado.ok) {
        updateTag('pedidos')
        if (resultado.nuevo) after(() => notificarAvanceTrabajo(id, 'entregado'))
    }
    return { ok: resultado.ok, mensaje: resultado.mensaje }
}
