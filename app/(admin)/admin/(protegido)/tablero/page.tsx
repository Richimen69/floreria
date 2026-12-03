import Link from 'next/link'
import { Suspense } from 'react'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { ESTADOS_TRABAJO } from '@/lib/pedidos'
import { PERIODOS, calcularPeriodo } from '@/lib/periodos'
import { formatearPrecio } from '@/lib/utils'
import { ahoraEnAcapulco } from '@/server/calendario'

import { GraficaBarras, Ranking, Tarjeta } from '@/components/admin/comun/Graficas'
import { MOTIVOS_NO_ENTREGA } from '@/lib/entregas'
import {
    clientesQueRegresan,
    coloniasConMasPedidos,
    estadosActuales,
    franjasMasPedidas,
    indicadoresEntregas,
    indicadoresVentas,
    motivosNoEntrega,
    productosMasVendidos,
    ventasEnElTiempo,
} from '@/server/consultas/pedidos/tablero'

type Props = { searchParams: Promise<{ periodo?: string; mes?: string }> }

const porcentaje = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)} %`)

// Cambio contra el periodo anterior: ▲ verde si sube, ▼ rojo si baja (o al revés si "menos es mejor")
function Cambio({ actual, anterior, menosEsMejor = false }: { actual: number; anterior: number; menosEsMejor?: boolean }) {
    if (!anterior) return <span className="text-xs text-texto-suave">sin datos para comparar</span>
    const cambio = (actual - anterior) / anterior
    if (Math.abs(cambio) < 0.005) return <span className="text-xs text-texto-suave">igual</span>
    const bueno = menosEsMejor ? cambio < 0 : cambio > 0
    return (
        <span className={`text-xs font-semibold ${bueno ? 'text-green-700' : 'text-red-700'}`}>
            {cambio > 0 ? '▲' : '▼'} {Math.abs(Math.round(cambio * 100))} %
        </span>
    )
}

function Indicador({ titulo, valor, detalle, cambio }: { titulo: string; valor: string; detalle?: string; cambio?: React.ReactNode }) {
    return (
        <div className="rounded-tarjeta border border-borde bg-superficie p-4 sm:p-5">
            <p className="text-sm text-texto-suave">{titulo}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-texto sm:text-3xl">{valor}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2">
                {cambio}
                {detalle && <span className="text-xs text-texto-suave">{detalle}</span>}
            </div>
        </div>
    )
}

async function Contenido({ searchParams }: Props) {
    const { periodo: clave, mes } = await searchParams
    const ahora = await ahoraEnAcapulco()
    const p = calcularPeriodo(clave, mes, ahora.fecha)

    const [estados, ventas, ventasAntes, entregas, entregasAntes, serie, franjas, productos, colonias, motivos, regresan] = await Promise.all([
        estadosActuales(),
        indicadoresVentas(p.actual),
        indicadoresVentas(p.anterior),
        indicadoresEntregas(p.actual),
        indicadoresEntregas(p.anterior),
        ventasEnElTiempo(p.actual),
        franjasMasPedidas(p.actual),
        productosMasVendidos(p.actual),
        coloniasConMasPedidos(p.actual),
        motivosNoEntrega(p.actual),
        clientesQueRegresan(p.actual),
    ])

    const tarjetasEstado = [
        { texto: 'Esperando pago', valor: estados.esperandoPago, clase: 'bg-orange-500 text-white', href: '/admin/pedidos?filtro=pendiente-pago' },
        ...(['pendiente', 'proceso', 'en_ruta', 'reprogramacion'] as const).map((e) => ({
            texto: ESTADOS_TRABAJO[e].texto,
            valor: estados[e],
            clase: ESTADOS_TRABAJO[e].clase,
            href: '/admin/pedidos?filtro=por-atender',
        })),
    ]

    return (
        <div className="space-y-8">
            {/* Ahora mismo: pedidos activos por estado */}
            <section className="space-y-3">
                <h2 className="font-titulos text-xl font-semibold text-texto">Ahora mismo</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {tarjetasEstado.map((t) => (
                        <Link key={t.texto} href={t.href} className={`rounded-tarjeta p-4 transition-transform hover:-translate-y-0.5 ${t.clase}`}>
                            <p className="text-sm font-medium opacity-90">{t.texto}</p>
                            <p className="mt-1 text-4xl font-bold tabular-nums">{t.valor}</p>
                        </Link>
                    ))}
                </div>
            </section>

            {/* Selector de periodo */}
            <section className="flex flex-wrap items-end gap-2">
                {PERIODOS.map((op) => {
                    const activo = !mes && (clave ?? 'hoy') === op.clave
                    return (
                        <Link
                            key={op.clave}
                            href={`/admin/tablero?periodo=${op.clave}`}
                            className={`rounded-full border px-4 py-2 text-sm font-medium ${activo ? 'border-primario bg-primario text-sobre-primario' : 'border-borde bg-superficie text-texto hover:border-primario/50'}`}
                        >
                            {op.texto}
                        </Link>
                    )
                })}
                <form className="flex items-center gap-2">
                    <input type="month" name="mes" defaultValue={mes ?? ''} className="rounded-full border border-borde bg-superficie px-3 py-1.5 text-base text-texto sm:text-sm" />
                    <button type="submit" className="rounded-full border border-borde px-3 py-2 text-sm font-medium text-texto hover:border-primario">Ver mes</button>
                </form>
            </section>

            {/* Ventas */}
            <section className="space-y-3">
                <h2 className="font-titulos text-xl font-semibold capitalize text-texto">
                    Ventas · {p.etiqueta} <span className="text-sm font-normal normal-case text-texto-suave">(por fecha de compra, {p.comparacion})</span>
                </h2>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Indicador titulo="Ventas cobradas" valor={formatearPrecio(ventas.ventas)} cambio={<Cambio actual={ventas.ventas} anterior={ventasAntes.ventas} />} />
                    <Indicador titulo="Pedidos pagados" valor={String(ventas.pagados)} cambio={<Cambio actual={ventas.pagados} anterior={ventasAntes.pagados} />} />
                    <Indicador titulo="Ticket promedio" valor={formatearPrecio(ventas.ticketPromedio)} cambio={<Cambio actual={ventas.ticketPromedio} anterior={ventasAntes.ticketPromedio} />} />
                    <Indicador
                        titulo="No pagados"
                        valor={String(ventas.noPagados)}
                        detalle={`${porcentaje(ventas.abandono)} de abandono`}
                        cambio={<Cambio actual={ventas.noPagados} anterior={ventasAntes.noPagados} menosEsMejor />}
                    />
                    <Indicador titulo="Pagos con Mercado Pago" valor={porcentaje(ventas.porcentajeMp)} detalle="del total cobrado" />
                    <Indicador titulo="Descuentos otorgados" valor={formatearPrecio(ventas.descuentos)} />
                    <Indicador titulo="Comisiones generadas" valor={formatearPrecio(ventas.comisiones)} />
                    <Indicador
                        titulo="Clientes que regresan"
                        valor={porcentaje(regresan.porcentaje)}
                        detalle={`${regresan.recurrentes} de ${regresan.total} pedidos`}
                    />
                </div>
            </section>

            {/* Entregas */}
            <section className="space-y-3">
                <h2 className="font-titulos text-xl font-semibold capitalize text-texto">
                    Entregas · {p.etiqueta} <span className="text-sm font-normal normal-case text-texto-suave">(por fecha de entrega)</span>
                </h2>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Indicador titulo="Entregados" valor={String(entregas.entregados)} cambio={<Cambio actual={entregas.entregados} anterior={entregasAntes.entregados} />} />
                    <Indicador titulo="Al primer intento" valor={porcentaje(entregas.primerIntento)} detalle={`${entregas.alPrimerIntento} de ${entregas.entregados}`} />
                    <Indicador
                        titulo="Reprogramaciones"
                        valor={String(entregas.intentosFallidos)}
                        cambio={<Cambio actual={entregas.intentosFallidos} anterior={entregasAntes.intentosFallidos} menosEsMejor />}
                    />
                    <Indicador titulo="Cancelados pagados" valor={String(entregas.cancelados)} cambio={<Cambio actual={entregas.cancelados} anterior={entregasAntes.cancelados} menosEsMejor />} />
                </div>
            </section>
            {/* Gráficas y rankings */}
            <section className="space-y-3">
                <Tarjeta
                    titulo={p.actual.inicio === p.actual.fin ? 'Ventas por hora' : 'Ventas por día'}
                    descripcion="Lo cobrado, según la fecha de compra"
                >
                    <GraficaBarras datos={serie} formato={formatearPrecio} />
                </Tarjeta>

                <div className="grid gap-3 lg:grid-cols-2">
                    <Tarjeta titulo="Productos más vendidos" descripcion="Por piezas vendidas">
                        <Ranking
                            datos={productos.map((x) => ({ etiqueta: x.etiqueta, valor: x.valor, detalle: formatearPrecio(x.ventas) }))}
                            sufijo="pzs"
                            vacio="Sin ventas en este periodo"
                        />
                    </Tarjeta>

                    <Tarjeta titulo="Franjas más pedidas" descripcion="Por fecha de entrega">
                        <Ranking datos={franjas} sufijo="pedidos" vacio="Sin entregas en este periodo" />
                    </Tarjeta>

                    <Tarjeta titulo="Colonias con más pedidos">
                        <Ranking datos={colonias} sufijo="pedidos" vacio="Sin ventas en este periodo" />
                    </Tarjeta>

                    <Tarjeta titulo="Motivos de no entrega" descripcion="Por fecha de entrega">
                        <Ranking
                            datos={motivos.map((m) => ({ etiqueta: MOTIVOS_NO_ENTREGA[m.motivo ?? ''] ?? 'Sin motivo', valor: m.valor }))}
                            vacio="Ninguna entrega fallida 🎉"
                        />
                    </Tarjeta>
                </div>
            </section>
        </div>
    )
}

function Esqueleto() {
    return (
        <div className="animate-pulse space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-tarjeta bg-borde" />)}
            </div>
            <div className="h-64 rounded-tarjeta bg-borde" />
        </div>
    )
}

export default function TableroPage({ searchParams }: Props) {
    return (
        <div>
            <EncabezadoPagina titulo="Tablero" descripcion="Cómo va el negocio." />
            <Suspense fallback={<Esqueleto />}>
                <Contenido searchParams={searchParams} />
            </Suspense>
        </div>
    )
}