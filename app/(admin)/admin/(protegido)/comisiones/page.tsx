import Link from 'next/link'
import { Suspense } from 'react'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { fechaCorta } from '@/lib/fechas'
import { whatsappMexico } from '@/lib/pedidos'
import { formatearPrecio } from '@/lib/utils'
import { ahoraEnAcapulco } from '@/server/calendario'
import { comisionesDelMes, type EstadoComision } from '@/server/consultas/ventas/comisiones'
import { TablaComisiones } from '@/components/admin/comisiones/TablaComisiones'

type Props = { searchParams: Promise<{ mes?: string }> }

const ETIQUETAS: Record<EstadoComision, { texto: string; clase: string }> = {
    por_pagar: { texto: 'Por pagar', clase: 'bg-amber-50 text-amber-900' },
    en_proceso: { texto: 'En proceso', clase: 'bg-fondo text-texto-suave' },
    pagada: { texto: 'Pagada', clase: 'bg-green-50 text-green-800' },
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
            {/* Elegir el mes */}
            <form className="flex flex-wrap items-end gap-3">
                <label className="space-y-1.5">
                    <span className="block text-sm font-medium text-texto">Mes (por fecha de entrega)</span>
                    <input type="month" name="mes" defaultValue={mes} className="rounded-xl border border-borde bg-superficie px-3 py-2 text-base text-texto sm:text-sm" />
                </label>
                <button type="submit" className="rounded-full border border-borde px-4 py-2 text-sm font-semibold text-texto hover:border-primario">Ver</button>
            </form>

            <div className="grid gap-3 sm:grid-cols-3">
                <Total titulo="Por pagar" valor={totales.porPagar} tono="text-amber-700" />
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