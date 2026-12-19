import Link from 'next/link'
import { Suspense } from 'react'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { fechaCorta, fechaLarga } from '@/lib/fechas'
import { whatsappMexico } from '@/lib/pedidos'
import { formatearPrecio } from '@/lib/utils'
import { ahoraEnAcapulco } from '@/server/calendario'
import { comisionesDelMes, listarSolicitudesPago, type SolicitudAdmin } from '@/server/consultas/ventas/comisiones'
import { TablaComisiones } from '@/components/admin/comisiones/TablaComisiones'
import { AccionesSolicitud } from '@/components/admin/comisiones/AccionesSolicitud'
import { CopiarDato } from '@/components/admin/comisiones/CopiarDato'
import { formatearClabe, formatearTarjeta } from '@/lib/cuentas-bancarias'
import { urlTemporalPrivada } from '@/lib/r2'

type Props = { searchParams: Promise<{ mes?: string }> }

const formatoFecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' })

type Solicitud = SolicitudAdmin & { comprobanteUrl: string | null }

// Agrega la liga temporal (privada) del comprobante
async function conComprobante(lista: SolicitudAdmin[]): Promise<Solicitud[]> {
    return Promise.all(lista.map(async (s) => ({ ...s, comprobanteUrl: s.comprobanteKey ? await urlTemporalPrivada(s.comprobanteKey) : null })))
}

function FilaSolicitud({ s, pagada }: { s: Solicitud; pagada: boolean }) {
    const whatsapp = whatsappMexico(
        s.telefono,
        pagada
            ? `Hola ${s.nombre}, ya te pagamos tus comisiones del código ${s.codigo}: ${formatearPrecio(s.montoCentavos)}.`
            : `Hola ${s.nombre}, recibimos tu solicitud de pago de comisiones por ${formatearPrecio(s.montoCentavos)}.`,
    )
    return (
        <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0 space-y-0.5">
                <p className="font-semibold text-texto">
                    {s.nombre} <span className="font-mono text-xs font-normal text-texto-suave">{s.codigo}</span>
                </p>
                <p className="text-xs text-texto-suave">
                    {s.lugar && `${s.lugar} · `}
                    {pagada && s.pagadaEn ? `Pagada el ${formatoFecha.format(s.pagadaEn)}${s.nota ? ` · ${s.nota}` : ''}` : `Solicitada el ${formatoFecha.format(s.solicitadaEn)}`}
                </p>
                <p className="text-xs text-texto-suave">
                    {s.folios.length} pedido(s): <span className="font-mono">{s.folios.join(', ')}</span>
                </p>
                {!pagada &&
                    (s.cuentaTitular ? (
                        <div className="mt-1.5 space-y-1 rounded-xl bg-fondo p-2.5 text-xs text-texto">
                            <p>
                                <span className="text-texto-suave">Depositar a:</span> {s.cuentaTitular} · {s.cuentaBanco}
                            </p>
                            {s.cuentaClabe && (
                                <p className="flex flex-wrap items-center gap-2">
                                    <span className="text-texto-suave">CLABE</span>
                                    <span className="font-mono">{formatearClabe(s.cuentaClabe)}</span>
                                    <CopiarDato valor={s.cuentaClabe} />
                                </p>
                            )}
                            {s.cuentaTarjeta && (
                                <p className="flex flex-wrap items-center gap-2">
                                    <span className="text-texto-suave">Tarjeta</span>
                                    <span className="font-mono">{formatearTarjeta(s.cuentaTarjeta)}</span>
                                    <CopiarDato valor={s.cuentaTarjeta} />
                                </p>
                            )}
                        </div>
                    ) : (
                        <p className="mt-1 text-xs text-red-700">El vendedor no ha capturado sus datos bancarios.</p>
                    ))}
                {pagada && s.comprobanteUrl && (
                    <a href={s.comprobanteUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-xs font-semibold text-primario hover:underline">
                        Ver comprobante
                    </a>
                )}
            </div>
            <div className="flex items-start gap-3">
                {whatsapp && (
                    <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="rounded-full bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700">
                        WhatsApp
                    </a>
                )}
                <div className="text-right">
                    <p className="font-semibold tabular-nums text-texto">{formatearPrecio(s.montoCentavos)}</p>
                    <AccionesSolicitud id={s.id} nombre={s.nombre} montoCentavos={s.montoCentavos} pagada={pagada} tieneComprobante={Boolean(s.comprobanteKey)} />
                </div>
            </div>
        </li>
    )
}

async function Solicitudes({ hoy }: { hoy: string }) {
    const lista = await listarSolicitudesPago()
    const [pendientes, pagadas] = await Promise.all([conComprobante(lista.pendientes), conComprobante(lista.pagadas)])
    const porDia = Object.groupBy(pendientes, (s) => s.fechaPago)

    return (
        <section className="space-y-4">
            <h2 className="font-titulos text-xl font-semibold text-texto">Solicitudes de pago de vendedores</h2>
            {pendientes.length === 0 ? (
                <p className="rounded-tarjeta border-2 border-dashed border-borde p-6 text-center text-sm text-texto-suave">No hay solicitudes pendientes.</p>
            ) : (
                Object.entries(porDia).map(([fecha, lista]) => {
                    const total = lista!.reduce((s, x) => s + x.montoCentavos, 0)
                    const atrasada = fecha < hoy
                    return (
                        <div key={fecha} className={`rounded-tarjeta border bg-superficie ${atrasada ? 'border-red-300' : 'border-borde'}`}>
                            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-borde px-4 py-3 sm:px-5">
                                <p className={`font-semibold first-letter:uppercase ${atrasada ? 'text-red-700' : 'text-texto'}`}>
                                    {atrasada ? 'Atrasada · ' : 'Pagar el '}
                                    {fechaLarga(fecha)}
                                </p>
                                <p className="text-sm text-texto-suave">
                                    Total: <strong className="text-texto">{formatearPrecio(total)}</strong>
                                </p>
                            </header>
                            <ul className="divide-y divide-borde">
                                {lista!.map((s) => <FilaSolicitud key={s.id} s={s} pagada={false} />)}
                            </ul>
                        </div>
                    )
                })
            )}

            {pagadas.length > 0 && (
                <details className="rounded-tarjeta border border-borde bg-superficie">
                    <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-texto sm:px-5">Pagadas recientemente ({pagadas.length})</summary>
                    <ul className="divide-y divide-borde border-t border-borde">
                        {pagadas.map((s) => <FilaSolicitud key={s.id} s={s} pagada />)}
                    </ul>
                </details>
            )}
        </section>
    )
}

function Total({ titulo, valor, tono }: { titulo: string; valor: number; tono?: string }) {
    return (
        <div className="rounded-tarjeta border border-borde bg-superficie p-4">
            <p className="text-sm text-texto-suave">{titulo}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${tono ?? 'text-texto'}`}>{formatearPrecio(valor)}</p>
        </div>
    )
}

async function Contenido({ searchParams }: Props) {
    const ahora = await ahoraEnAcapulco()
    const { mes: mesParam } = await searchParams
    const mes = mesParam && /^\d{4}-\d{2}$/.test(mesParam) ? mesParam : ahora.fecha.slice(0, 7)

    const { personas, totales } = await comisionesDelMes(mes)
    const nombreMes = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mes}-15T12:00:00Z`))

    return (
        <div className="space-y-6">
            <Solicitudes hoy={ahora.fecha} />

            <h2 className="border-t border-borde pt-6 font-titulos text-xl font-semibold text-texto">Comisiones por mes</h2>
            <p className="-mt-4 text-sm text-texto-suave">
                Todas las comisiones según la fecha de entrega. Las que están “En solicitud” se pagan desde la sección de arriba.
            </p>

            {/* Elegir el mes */}
            <form className="flex flex-wrap items-end gap-3">
                <label className="space-y-1.5">
                    <span className="block text-sm font-medium text-texto">Mes (por fecha de entrega)</span>
                    <input type="month" name="mes" defaultValue={mes} className="rounded-xl border border-borde bg-superficie px-3 py-2 text-base text-texto sm:text-sm" />
                </label>
                <button type="submit" className="rounded-full border border-borde px-4 py-2 text-sm font-semibold text-texto hover:border-primario">Ver</button>
            </form>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Total titulo="Por pagar" valor={totales.porPagar} tono="text-amber-700" />
                <Total titulo="En solicitud" valor={totales.solicitada} tono="text-sky-700" />
                <Total titulo="En proceso" valor={totales.enProceso} />
                <Total titulo="Pagadas" valor={totales.pagada} tono="text-green-700" />
            </div>

            {personas.length === 0 ? (
                <p className="rounded-tarjeta border-2 border-dashed border-borde p-10 text-center text-sm text-texto-suave">
                    No hay comisiones con entregas en {nombreMes}.
                </p>
            ) : (
                personas.map((p) => {
                    const resumen =
                        `Hola ${p.nombre}, tu resumen de comisiones de ${nombreMes} con tu código ${p.codigo}:\n` +
                        p.pedidos.filter((x) => x.estado === 'por_pagar').map((x) => `• ${x.folio} (${fechaCorta(x.fechaEntrega)}): ${formatearPrecio(x.comisionCentavos)}`).join('\n') +
                        `\nTotal: ${formatearPrecio(p.porPagar)}`
                    const whatsapp = whatsappMexico(p.telefono, resumen)

                    return (
                        <section key={p.codigo} className="rounded-tarjeta border border-borde bg-superficie">
                            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-borde px-4 py-3 sm:px-5">
                                <div>
                                    <p className="font-semibold text-texto">{p.nombre}</p>
                                    <p className="text-xs text-texto-suave">
                                        <Link href={p.codigoId ? `/admin/codigos/${p.codigoId}` : '/admin/codigos'} className="font-mono hover:text-primario">{p.codigo}</Link>
                                        {p.lugar && ` · ${p.lugar}`}
                                        {p.telefono && ` · ${p.telefono}`}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm text-texto-suave">
                                        Por pagar: <strong className="text-texto">{formatearPrecio(p.porPagar)}</strong>
                                    </span>
                                    {p.porPagar > 0 && whatsapp && (
                                        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="rounded-full bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700">
                                            Enviar resumen
                                        </a>
                                    )}
                                </div>
                            </header>

                            <TablaComisiones
                                nombre={p.nombre}
                                filas={p.pedidos.map((x) => ({
                                    id: x.id,
                                    folio: x.folio,
                                    entrega: fechaCorta(x.fechaEntrega),
                                    ventaNeta: x.ventaNeta,
                                    comisionCentavos: x.comisionCentavos,
                                    estado: x.estado,
                                }))}
                            />
                        </section>
                    )
                })
            )}
        </div>
    )
}

export default function ComisionesPage({ searchParams }: Props) {
    return (
        <div>
            <EncabezadoPagina titulo="Comisiones" descripcion="Lo que se le debe a cada persona por los pedidos con su código." />
            <Suspense fallback={<div className="h-64 animate-pulse rounded-tarjeta bg-borde" />}>
                <Contenido searchParams={searchParams} />
            </Suspense>
        </div>
    )
}