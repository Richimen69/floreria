import type { Metadata } from 'next'
import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { asc, eq } from 'drizzle-orm'
import { PinRepartidor } from '@/components/sitio/entrega/PinRepartidor'
import { RegistroEntrega } from '@/components/sitio/entrega/RegistroEntrega'
import { db } from '@/db'
import { pedidoItems, pedidos } from '@/db/schema'
import { MOTIVOS_NO_ENTREGA, PARENTESCOS_ENTREGA } from '@/lib/entregas'
import { fechaLarga } from '@/lib/fechas'
import { LUGARES } from '@/lib/lugares'
import { ESTADOS_TRABAJO } from '@/lib/pedidos'
import { COOKIE_REPARTIDOR, sesionRepartidorValida } from '@/lib/sesion-repartidor'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { connection } from 'next/server'

export const metadata: Metadata = { title: 'Registrar entrega', robots: { index: false, follow: false } }

type Props = { params: Promise<{ token: string }> }

async function Contenido({ params }: Props) {
    await connection()
    const { token } = await params
    if (!/^[0-9a-f-]{36}$/i.test(token)) notFound()

    const [almacen, ajustes] = await Promise.all([cookies(), obtenerAjustes()])
    if (!sesionRepartidorValida(almacen.get(COOKIE_REPARTIDOR)?.value, ajustes.pinRepartidoresHash)) {
        return <PinRepartidor />
    }

    // Solo lo necesario para entregar: sin precios ni datos de quien compró
    const [p] = await db
        .select({
            id: pedidos.id,
            folio: pedidos.folio,
            fechaEntrega: pedidos.fechaEntrega,
            bloqueInicio: pedidos.bloqueInicio,
            bloqueFin: pedidos.bloqueFin,
            destinatarioNombre: pedidos.destinatarioNombre,
            destinatarioTelefono: pedidos.destinatarioTelefono,
            calle: pedidos.calle,
            coloniaNombre: pedidos.coloniaNombre,
            cp: pedidos.cp,
            referencias: pedidos.referencias,
            tipoLugar: pedidos.tipoLugar,
            nombreLugar: pedidos.nombreLugar,
            detalleLugar: pedidos.detalleLugar,
            latitud: pedidos.entregaLatitud,
            longitud: pedidos.entregaLongitud,
            tarjetaEnBlanco: pedidos.tarjetaEnBlanco,
            estadoTrabajo: pedidos.estadoTrabajo,
            estadoPago: pedidos.estadoPago,
            entregadoEn: pedidos.entregadoEn,
            entregaRecibio: pedidos.entregaRecibio,
            entregaParentesco: pedidos.entregaParentesco,
            noEntregaMotivo: pedidos.noEntregaMotivo,
        })
        .from(pedidos)
        .where(eq(pedidos.tokenEntrega, token))
        .limit(1)
    if (!p) notFound()

    const productos = await db
        .select({ nombre: pedidoItems.nombre, cantidad: pedidoItems.cantidad, diseno: pedidoItems.disenoNombre })
        .from(pedidoItems)
        .where(eq(pedidoItems.pedidoId, p.id))
        .orderBy(asc(pedidoItems.id))

    const estado = ESTADOS_TRABAJO[p.estadoTrabajo]
    const lugar = LUGARES[p.tipoLugar as keyof typeof LUGARES]
    const hayPunto = p.latitud != null && p.longitud != null
    const destino = hayPunto ? `${p.latitud},${p.longitud}` : encodeURIComponent(`${p.calle}, ${p.coloniaNombre}, ${p.cp}, Acapulco`)
    const formatoHora = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' })

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-2xl font-semibold text-texto">{p.folio}</p>
                <span className={`rounded-full px-3 py-1 text-sm font-semibold ${estado.clase}`}>{estado.texto}</span>
            </div>

            <section className="space-y-2 rounded-tarjeta border border-borde bg-superficie p-5 text-base">
                <p className="font-semibold text-texto first-letter:uppercase">{fechaLarga(p.fechaEntrega)} · {p.bloqueInicio} a {p.bloqueFin}</p>
                <p className="text-texto">
                    <span className="text-texto-suave">Recibe: </span>{p.destinatarioNombre}
                </p>
                {p.destinatarioTelefono && (
                    <a href={`tel:${p.destinatarioTelefono}`} className="inline-block rounded-full bg-primario px-4 py-2 text-sm font-semibold text-sobre-primario">
                        📞 Llamar {p.destinatarioTelefono}
                    </a>
                )}
                <p className="text-texto">{p.calle}, {p.coloniaNombre}, C.P. {p.cp}</p>
                {p.tipoLugar !== 'casa' && lugar && (
                    <p className="text-texto">{lugar.texto}: {p.nombreLugar}{p.detalleLugar && ` · ${p.detalleLugar}`}</p>
                )}
                {p.referencias && <p className="text-texto-suave">{p.referencias}</p>}
                <div className="flex flex-wrap gap-2 pt-1">
                    <a href={`https://www.google.com/maps/dir/?api=1&destination=${destino}`} className="rounded-full border border-borde px-4 py-2 text-sm font-semibold text-texto">Google Maps</a>
                    {hayPunto && (
                        <a href={`https://waze.com/ul?ll=${p.latitud},${p.longitud}&navigate=yes`} className="rounded-full border border-borde px-4 py-2 text-sm font-semibold text-texto">Waze</a>
                    )}
                </div>
            </section>

            <section className="space-y-1 rounded-tarjeta border border-borde bg-superficie p-5 text-base">
                {productos.map((x, i) => (
                    <p key={i} className="text-texto">
                        {x.cantidad} × {x.nombre}
                        {x.diseno && <span className="text-texto-suave"> · {x.diseno}</span>}
                    </p>
                ))}
                {p.tarjetaEnBlanco && <p className="text-sm font-semibold text-texto">Tarjeta en blanco</p>}
            </section>

            {p.estadoTrabajo === 'entregado' ? (
                <p className="rounded-tarjeta bg-green-600 p-5 text-center text-lg font-semibold text-white">
                    ✓ Entregado{p.entregadoEn && ` el ${formatoHora.format(p.entregadoEn)}`}
                    {p.entregaRecibio && (
                        <span className="mt-1 block text-sm font-normal">
                            Recibió {p.entregaRecibio}
                            {p.entregaParentesco && ` (${PARENTESCOS_ENTREGA[p.entregaParentesco] ?? p.entregaParentesco})`}
                        </span>
                    )}
                </p>
            ) : p.estadoTrabajo === 'reprogramacion' ? (
                <p className="rounded-tarjeta bg-red-600 p-5 text-center text-lg font-semibold text-white">
                    No entregado: {MOTIVOS_NO_ENTREGA[p.noEntregaMotivo ?? ''] ?? 'sin motivo'}
                </p>
            ) : p.estadoPago === 'pagado' && (p.estadoTrabajo === 'proceso' || p.estadoTrabajo === 'en_ruta') ? (
                <RegistroEntrega
                    token={token}
                    motivos={MOTIVOS_NO_ENTREGA}
                    parentescos={PARENTESCOS_ENTREGA}
                    destinatarioNombre={p.destinatarioNombre ?? ''}
                />
            ) : (
                <p className="rounded-tarjeta bg-amber-100 p-5 text-center text-base font-semibold text-amber-950">
                    Este pedido todavía no está listo para entregarse. Consulta con la florería.
                </p>
            )}
        </div>
    )
}

export default function EntregaPage({ params }: Props) {
    return (
        <div className="mx-auto max-w-md px-4 pt-6 pb-24">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-tarjeta bg-borde" />}>
                <Contenido params={params} />
            </Suspense>
        </div>
    )
}