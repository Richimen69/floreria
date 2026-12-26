import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { fechaLarga } from '@/lib/fechas'
import { formatearPrecio } from '@/lib/utils'
import { obtenerPedidoPorToken } from '@/server/consultas/pedidos/pedidos'
import { LUGARES } from '@/lib/lugares'
import { VolverAPedir } from '@/components/sitio/pedido/VolverAPedir'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { vencerPedidosExpirados } from '@/server/vencimientos'
import { PagoTransferencia } from '@/components/sitio/pedido/PagoTransferencia'
import { PagoMercadoPago } from '@/components/sitio/pedido/PagoMercadoPago'
import { PagoWhatsapp } from '@/components/sitio/pedido/PagoWhatsapp'
import { ESTADOS_PAGO, whatsappMexico } from '@/lib/pedidos'
import { CopiarCodigo } from '@/components/sitio/vendedor/CopiarCodigo'
import { EsperarConfirmacion } from '@/components/sitio/pedido/EsperarConfirmacion'
import { ReprogramarEntrega } from '@/components/sitio/pedido/ReprogramarEntrega'
import { MOTIVOS_NO_ENTREGA, PARENTESCOS_ENTREGA } from '@/lib/entregas'
import { enlaceWhatsapp } from '@/lib/whatsapp'
import { opcionesReprogramacion } from '@/server/reprogramacion'
import { SeguimientoPedido } from '@/components/sitio/pedido/SeguimientoPedido'

export const metadata: Metadata = { title: 'Tu pedido', robots: { index: false, follow: false } }

type Props = {
    params: Promise<{ token: string }>
    searchParams: Promise<{ pago?: string; compartir?: string }>
}

async function Detalle({ params, searchParams }: Props) {
    const { token } = await params
    const { pago: regreso, compartir } = await searchParams
    await vencerPedidosExpirados()

    const [p, ajustes] = await Promise.all([obtenerPedidoPorToken(token), obtenerAjustes()])
    if (!p) notFound()

    const reprogramar =
        p.estadoTrabajo === 'reprogramacion' && p.reprogramarHasta ? await opcionesReprogramacion(p.reprogramarHasta) : null
    const whatsappReprogramar = enlaceWhatsapp(ajustes.whatsapp, `Hola, necesito reprogramar la entrega de mi pedido ${p.folio}.`)

    // ¿El límite de pago es el cierre del horario de entrega? Pasa cuando el pedido se hizo cerca del cierre:
    // vence antes de que termine el plazo normal, el mismo día de la entrega y antes de que empiece el horario
    const plazoNormalMs = (p.metodoPago === 'whatsapp' ? ajustes.plazoWhatsappHoras * 60 : ajustes.plazoPagoMinutos) * 60_000
    const enAcapulco = (d: Date, opciones: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', ...opciones }).format(d)
    const porCierre = Boolean(
        p.pagoVenceEn &&
            p.pagoVenceEn.getTime() < p.creadoEn.getTime() + plazoNormalMs - 60_000 &&
            enAcapulco(p.pagoVenceEn, { year: 'numeric', month: '2-digit', day: '2-digit' }) === p.fechaEntrega &&
            enAcapulco(p.pagoVenceEn, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) <= p.bloqueInicio,
    )
    const plazo = {
        porCierre,
        horario: `${fechaLarga(p.fechaEntrega)}, de ${p.bloqueInicio} a ${p.bloqueFin}`,
        bloque: `${p.bloqueInicio} a ${p.bloqueFin}`,
    }

    const pago = ESTADOS_PAGO[p.estadoPago]
    const esMercadoPago = p.metodoPago === 'mercadopago'
    const esWhatsapp = p.metodoPago === 'whatsapp'
    const whatsappPago = esWhatsapp
        ? enlaceWhatsapp(
            ajustes.whatsapp,
            `Hola, quiero acordar el pago de mi pedido ${p.folio} por ${formatearPrecio(p.totalCentavos)}.`,
        )
        : null

    return (
        <div className="mx-auto max-w-2xl space-y-6 px-4 pt-8 sm:px-6 sm:pt-12">
            <SeguimientoPedido estadoTrabajo={p.estadoTrabajo} estadoPago={p.estadoPago} entregadoEn={p.entregadoEn} />
            <div className="text-center">
                <p className="text-sm text-texto-suave">Pedido</p>
                <h1 className="font-titulos text-4xl font-semibold tracking-wide text-texto">{p.folio}</h1>
                <span className={`mt-3 inline-block rounded-full px-3 py-1 text-sm font-semibold ${pago.clase}`}>{pago.texto}</span>
            </div>

            {/* Pedido que un vendedor capturó para su cliente: enlace para compartir */}
            {compartir === '1' && p.creadoPorVendedor && (() => {
                const enlace = `${process.env.SITIO_URL ?? ''}/pedido/${p.token}`
                const whatsappCliente = whatsappMexico(
                    p.compradorTelefono,
                    `Hola ${p.compradorNombre}, este es tu pedido ${p.folio} de ${ajustes.nombre} por ${formatearPrecio(p.totalCentavos)}. Aquí puedes verlo y pagarlo: ${enlace}`,
                )
                return (
                    <section className="space-y-3 rounded-tarjeta border-2 border-primario/40 bg-primario-suave p-5 text-sm">
                        <h2 className="font-titulos text-lg font-semibold text-primario-oscuro">Manda este enlace a tu cliente</h2>
                        <p className="text-primario-oscuro">Desde ahí {p.compradorNombre} ve su pedido y lo paga antes de que venza el plazo.</p>
                        <div className="flex items-center gap-2 rounded-xl bg-superficie p-3">
                            <span className="min-w-0 flex-1 truncate font-mono text-xs text-texto">{enlace}</span>
                            <CopiarCodigo codigo={enlace} />
                        </div>
                        {whatsappCliente && (
                            <a href={whatsappCliente} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-[#25d366] px-4 py-2 font-semibold text-white hover:opacity-90">
                                Enviar por WhatsApp a {p.compradorNombre}
                            </a>
                        )}
                    </section>
                )
            })()}

            {p.estadoTrabajo === 'entregado' && p.entregaRecibio && (
                <section className="space-y-1 rounded-tarjeta border-2 border-green-300 bg-green-50 p-5 text-sm text-green-900">
                    <h2 className="font-titulos text-xl font-semibold">Tu pedido fue entregado</h2>
                    {p.entregadoEn && (
                        <p>
                            {new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Mexico_City' }).format(p.entregadoEn)}
                        </p>
                    )}
                    <p>
                        Recibió: <strong>{p.entregaRecibio}</strong>
                        {p.entregaParentesco && ` (${PARENTESCOS_ENTREGA[p.entregaParentesco] ?? p.entregaParentesco})`}
                    </p>
                    {p.entregaNota && <p>Notas del repartidor: {p.entregaNota}</p>}
                </section>
            )}

            {p.estadoTrabajo === 'reprogramacion' && (
                <section className="space-y-4 rounded-tarjeta border-2 border-red-300 bg-red-50 p-5">
                    <div>
                        <h2 className="font-titulos text-xl font-semibold text-red-900">No pudimos entregar tu pedido</h2>
                        <p className="mt-1 text-sm text-red-900">
                            Motivo: {MOTIVOS_NO_ENTREGA[p.noEntregaMotivo ?? ''] ?? 'no especificado'}
                            {p.noEntregaNota && ` · ${p.noEntregaNota}`}
                        </p>
                        <p className="mt-1 text-sm text-red-900">Elige una nueva fecha y franja; la nueva entrega no tiene costo.</p>
                    </div>

                    {reprogramar && !reprogramar.vencido ? (
                        <ReprogramarEntrega token={p.token} fechas={reprogramar.fechas} hoy={reprogramar.hoy} />
                    ) : (
                        <div className="space-y-3 text-sm text-red-900">
                            <p>El plazo para reprogramar en línea ya venció. Escríbenos y lo resolvemos contigo.</p>
                            {whatsappReprogramar && (
                                <a href={whatsappReprogramar} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-primario px-4 py-2 font-semibold text-sobre-primario">
                                    Escribir por WhatsApp
                                </a>
                            )}
                        </div>
                    )}
                </section>
            )}

            {/* ───────── Pago por transferencia ───────── */}
            {p.estadoPago === 'pendiente' && p.metodoPago === 'transferencia' && p.pagoVenceEn && ajustes.clabe && (
                <PagoTransferencia
                    token={p.token}
                    folio={p.folio}
                    totalCentavos={p.totalCentavos}
                    venceEn={p.pagoVenceEn.toISOString()}
                    banco={ajustes.banco ?? ''}
                    titular={ajustes.titularCuenta ?? ''}
                    clabe={ajustes.clabe}
                    {...plazo}
                />
            )}

            {/* ───────── Acordar pago por WhatsApp ───────── */}
            {p.estadoPago === 'pendiente' && esWhatsapp && p.pagoVenceEn && whatsappPago && (
                <PagoWhatsapp
                    token={p.token}
                    folio={p.folio}
                    totalCentavos={p.totalCentavos}
                    venceEn={p.pagoVenceEn.toISOString()}
                    enlace={whatsappPago}
                    {...plazo}
                />
            )}

            {p.estadoPago === 'en_revision' && (
                <p className="rounded-tarjeta bg-blue-50 p-4 text-center text-sm text-blue-900">
                    {esMercadoPago
                        ? 'Mercado Pago está revisando tu pago. Te avisaremos por correo en cuanto se confirme.'
                        : 'Recibimos tu comprobante. Lo estamos verificando y te avisaremos en cuanto se confirme el pago.'}
                </p>
            )}

            {/* ───────── Pago con Mercado Pago ───────── */}
            {p.estadoPago === 'pendiente' && regreso === 'aprobado' && (
                <>
                    <EsperarConfirmacion />
                    <p className="rounded-tarjeta bg-green-50 p-4 text-center text-sm text-green-800">
                        ¡Recibimos tu pago! Lo estamos confirmando con Mercado Pago; esta página se actualizará en unos segundos.
                    </p>
                </>
            )}
            {p.estadoPago === 'pendiente' && esMercadoPago && p.mpEstado === 'in_process' && regreso !== 'aprobado' && (
                <p className="rounded-tarjeta bg-blue-50 p-4 text-center text-sm text-blue-900">
                    Mercado Pago está revisando tu pago. Te avisaremos por correo en cuanto se confirme.
                </p>
            )}
            {p.estadoPago === 'pendiente' && regreso === 'pendiente' && (
                <p className="rounded-tarjeta bg-blue-50 p-4 text-center text-sm text-blue-900">
                    Tu pago está en proceso. Te avisaremos por correo en cuanto se confirme.
                </p>
            )}
            {p.estadoPago === 'pendiente' && regreso === 'fallido' && (
                <p className="rounded-tarjeta bg-red-50 p-4 text-center text-sm text-red-800">
                    El pago no se completó. Puedes intentarlo de nuevo con otra tarjeta.
                </p>
            )}

            {p.estadoPago === 'pendiente' && esMercadoPago && p.pagoVenceEn && regreso !== 'aprobado' && (
                <PagoMercadoPago token={p.token} totalCentavos={p.totalCentavos} venceEn={p.pagoVenceEn.toISOString()} {...plazo} />
            )}

            {/* ───────── Pedido cancelado por pago ───────── */}
            {(p.estadoPago === 'rechazado' || p.estadoPago === 'vencido') && (
                <div className="space-y-3 rounded-tarjeta bg-red-50 p-5 text-center text-sm text-red-900">
                    <p>
                        {p.estadoPago === 'vencido'
                            ? esMercadoPago || esWhatsapp
                                ? 'No se completó el pago a tiempo, así que el pedido se canceló y el horario se liberó.'
                                : 'No recibimos tu comprobante a tiempo, así que el pedido se canceló y el horario se liberó.'
                            : `No pudimos confirmar tu pago${p.motivoRechazo ? `: ${p.motivoRechazo}` : '.'} El pedido se canceló.`}
                    </p>
                    <VolverAPedir items={p.items.map((i) => ({ productoId: i.productoId, cantidad: i.cantidad, diseno: i.diseno }))} />
                </div>
            )}

            <section className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-5 text-sm">
                <h2 className="font-titulos text-lg font-semibold text-texto">Entrega</h2>
                <p className="text-texto first-letter:uppercase">{fechaLarga(p.fechaEntrega)}, de {p.bloqueInicio} a {p.bloqueFin}</p>
                <p className="text-texto-suave">
                    Para {p.destinatarioNombre} · {p.destinatarioTelefono}
                    <br />
                    {p.calle}, {p.coloniaNombre}, C.P. {p.cp}
                    {p.referencias && <><br />{p.referencias}</>}
                </p>
                {p.tipoLugar !== 'casa' && (
                    <p className="text-texto-suave">
                        {LUGARES[p.tipoLugar].texto}: {p.nombreLugar}
                        {p.detalleLugar && ` · ${p.detalleLugar}`}
                        {p.relacionLugar && ` · ${LUGARES[p.tipoLugar].relaciones?.[p.relacionLugar] ?? ''}`}
                    </p>
                )}

                {p.tarjetaEnBlanco ? (
                    <p className="text-texto-suave">Tarjeta en blanco</p>
                ) : (
                    p.mensajeTarjeta && (
                        <div className="rounded-xl bg-amber-50 p-4 text-stone-800">
                            {p.paraTarjeta && <p className="text-xs text-stone-600">Para: {p.paraTarjeta}</p>}
                            <p className="mt-1 font-titulos text-lg">“{p.mensajeTarjeta}”</p>
                            <p className="mt-2 text-sm text-stone-600">
                                {p.anonimo ? '— Anónimo' : p.firmaTarjeta && `— ${p.firmaTarjeta}`}
                            </p>
                        </div>
                    )
                )}
            </section>

            <section className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-5 text-sm">
                <h2 className="font-titulos text-lg font-semibold text-texto">Productos</h2>
                <ul className="space-y-3">
                    {p.items.map((i) => (
                        <li key={i.id} className="flex items-center gap-3">
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-primario-suave">
                                {i.imagen && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={i.imagen} alt="" className="h-full w-full object-cover" />
                                )}
                            </div>
                            <span className="min-w-0 flex-1 text-texto">
                                {i.cantidad} × {i.nombre}
                                {i.disenoNombre && <span className="block text-xs text-texto-suave">Diseño: {i.disenoNombre}</span>}
                            </span>
                            <span className="shrink-0 text-texto">{formatearPrecio(i.subtotalCentavos)}</span>
                        </li>
                    ))}
                </ul>
                <div className="space-y-1 border-t border-borde pt-3">
                    <div className="flex justify-between text-texto-suave"><span>Productos</span><span>{formatearPrecio(p.subtotalCentavos)}</span></div>
                    <div className="flex justify-between text-texto-suave"><span>Envío</span><span>{p.envioCentavos ? formatearPrecio(p.envioCentavos) : 'Gratis'}</span></div>
                    {p.descuentoCentavos > 0 && (
                        <div className="flex justify-between text-green-700">
                            <span>Descuento{p.codigoTexto ? ` (${p.codigoTexto})` : ''}</span>
                            <span>−{formatearPrecio(p.descuentoCentavos)}</span>
                        </div>
                    )}
                    {p.puntosUsados > 0 && (
                        <div className="flex justify-between text-green-700">
                            <span>Puntos usados ({p.puntosUsados})</span>
                            <span>−{formatearPrecio(p.puntosUsados * 100)}</span>
                        </div>
                    )}
                    <div className="flex justify-between text-base font-semibold text-texto"><span>Total</span><span>{formatearPrecio(p.totalCentavos)}</span></div>
                </div>
            </section>

            {p.requiereFactura && (
                <section className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-5 text-sm">
                    <h2 className="font-titulos text-lg font-semibold text-texto">Factura</h2>
                    <p className="text-texto-suave">
                        RFC <span className="font-mono text-texto">{p.facturaRfc}</span> · {p.facturaRazonSocial}
                    </p>
                    {p.facturaEstado === 'emitida' ? (
                        <div className="flex flex-wrap gap-2">
                            <a href={`/pedido/${p.token}/factura?tipo=pdf`} className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro">
                                Descargar PDF
                            </a>
                            <a href={`/pedido/${p.token}/factura?tipo=xml`} className="rounded-full border border-borde px-4 py-2 text-xs font-semibold text-texto hover:border-primario">
                                Descargar XML
                            </a>
                        </div>
                    ) : (
                        <p className="text-texto-suave">Tu factura está en proceso. Te avisaremos por correo cuando esté lista.</p>
                    )}
                </section>
            )}

            {!p.usuarioId && (
                <p className="rounded-tarjeta bg-fondo p-4 text-center text-sm text-texto-suave">
                    Guarda esta página: con este enlace puedes ver y seguir tu pedido. También te lo mandamos a tu correo.
                </p>
            )}
            <p className="flex justify-center gap-6 text-sm">
                {p.usuarioId && <Link href="/cuenta/pedidos" className="font-medium text-primario hover:underline">Ver mis pedidos</Link>}
                <Link href="/catalogo" className="font-medium text-primario hover:underline">Seguir viendo el catálogo</Link>
            </p>
            <p className="text-center text-xs text-texto-suave">
                ¿Necesitas cancelar? Consulta nuestra{' '}
                <Link href="/cancelaciones" className="text-primario underline">política de cancelaciones y reembolsos</Link>.
            </p>
        </div>
    )
}

export default function PedidoPage({ params, searchParams }: Props) {
    return (
        <Suspense fallback={<div className="mx-auto mt-12 h-96 max-w-2xl animate-pulse rounded-tarjeta bg-borde" />}>
            <Detalle params={params} searchParams={searchParams} />
        </Suspense>
    )
}