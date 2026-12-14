import Link from 'next/link'
import { Suspense } from 'react'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { fechaLarga, sumarDias } from '@/lib/fechas'
import { ESTADOS_PAGO, ESTADOS_TRABAJO } from '@/lib/pedidos'
import { formatearPrecio } from '@/lib/utils'
import { ahoraEnAcapulco, proximosDias } from '@/server/calendario'
import {
  FILAS_TABLERO,
  alertasCatalogo,
  indicadoresPedidos,
  pagosMercadoPagoPorRevisar,
  pedidosHoyYManana,
  pedidosPorReprogramar,
  tableroEstados,
  type FilaTablero,
} from '@/server/consultas/pedidos/resumen'
import { vencerPedidosExpirados } from '@/server/vencimientos'

function Seccion({ titulo, accion, children }: { titulo: string; accion?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-tarjeta border border-borde bg-superficie">
      <header className="flex items-center justify-between gap-3 border-b border-borde px-4 py-3 sm:px-5">
        <h2 className="font-titulos text-lg font-semibold text-texto">{titulo}</h2>
        {accion}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

// Cómo se ve cada fila del tablero y a qué lista de pedidos lleva
const FILAS: Record<FilaTablero, { texto: string; clase: string; href: string }> = {
  pendiente: { texto: 'Pendiente', clase: ESTADOS_TRABAJO.pendiente.clase, href: '/admin/pedidos?filtro=pagados' },
  pendiente_pago: { texto: 'Pendiente de pago', clase: ESTADOS_PAGO.pendiente.clase, href: '/admin/pedidos?filtro=pendiente-pago' },
  proceso: { texto: 'Proceso', clase: ESTADOS_TRABAJO.proceso.clase, href: '/admin/pedidos?filtro=pagados' },
  en_ruta: { texto: 'En ruta', clase: ESTADOS_TRABAJO.en_ruta.clase, href: '/admin/pedidos?filtro=pagados' },
  reprogramacion: { texto: 'Reprogramación', clase: ESTADOS_TRABAJO.reprogramacion.clase, href: '/admin/pedidos' },
  entregado: { texto: 'Entregados', clase: ESTADOS_TRABAJO.entregado.clase, href: '/admin/pedidos?filtro=historial' },
}

// Colores por día, iguales al sistema que ya usa la florería
const COLORES_DIA = [
  { encabezado: 'bg-green-600 text-white', celda: 'bg-green-50' }, // hoy
  { encabezado: 'bg-yellow-400 text-yellow-950', celda: 'bg-yellow-50' }, // mañana
  { encabezado: 'bg-purple-600 text-white', celda: 'bg-purple-50' }, // pasado mañana
]
const COLOR_TOTAL = { encabezado: 'bg-sky-200 text-sky-950', celda: 'bg-sky-50' } // azul pastel

const diaCorto = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })

function TableroEstados({ fechas, conteos, cobradoHoy }: {
  fechas: string[]
  conteos: Record<FilaTablero, number[]>
  cobradoHoy: number
}) {
  const columnas = ['Hoy', 'Mañana', diaCorto.format(new Date(`${fechas[2]}T12:00:00Z`))]
  const totalDe = (n: number[]) => n.reduce((a, b) => a + b, 0)
  const totalesDia = [0, 1, 2].map((i) => FILAS_TABLERO.reduce((s, f) => s + conteos[f][i], 0))
  const celda = (n: number) => (n > 0 ? n : <span className="text-texto-suave/50">–</span>)

  return (
    <section className="rounded-tarjeta border border-borde bg-superficie">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-borde px-4 py-3 sm:px-5">
        <h2 className="font-titulos text-lg font-semibold text-texto">Pedidos por estado</h2>
        <p className="text-xs text-texto-suave sm:text-sm">
          Cobrado de las entregas de hoy: <strong className="text-texto">{formatearPrecio(cobradoHoy)}</strong>
        </p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[300px] text-sm">
          <thead>
            <tr className="text-xs text-texto-suave">
              <th className="px-2 py-2 text-left font-medium sm:px-5">Estado</th>
              {columnas.map((c, i) => (
                <th key={c} className="px-0.5 py-2 text-center font-medium sm:px-1">
                  <span className={`inline-block rounded-full px-1.5 py-1 text-[11px] font-semibold capitalize sm:min-w-16 sm:px-2 sm:text-xs ${COLORES_DIA[i].encabezado}`}>
                    {i === 1 ? <><span className="sm:hidden">Mañ.</span><span className="hidden sm:inline">{c}</span></> : c}
                  </span>
                </th>
              ))}
              <th className="px-0.5 py-2 text-center sm:px-1 sm:pr-5">
                <span className={`inline-block rounded-full px-1.5 py-1 text-[11px] font-semibold sm:min-w-16 sm:px-2 sm:text-xs ${COLOR_TOTAL.encabezado}`}>Total</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {FILAS_TABLERO.map((f) => {
              const fila = FILAS[f]
              return (
                <tr key={f} className="hover:bg-fondo/60">
                  <td className="px-2 py-2.5 sm:px-5">
                    <Link href={fila.href} className="inline-flex items-center gap-1.5 text-xs leading-tight hover:underline sm:gap-2 sm:text-sm">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${fila.clase}`} aria-hidden />
                      <span className="text-texto">{fila.texto}</span>
                    </Link>
                  </td>
                  {conteos[f].map((n, i) => (
                    <td key={i} className={`px-1 py-2.5 text-center text-sm tabular-nums text-texto sm:px-2 sm:text-base ${COLORES_DIA[i].celda}`}>{celda(n)}</td>
                  ))}
                  <td className={`px-1 py-2.5 text-center text-sm font-semibold tabular-nums text-texto sm:px-5 sm:text-base ${COLOR_TOTAL.celda}`}>{celda(totalDe(conteos[f]))}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-borde text-texto">
              <td className="px-2 py-2.5 text-xs font-semibold sm:px-5 sm:text-sm">Total</td>
              {totalesDia.map((n, i) => (
                <td key={i} className={`px-1 py-2.5 text-center text-sm font-semibold tabular-nums sm:px-2 sm:text-base ${COLORES_DIA[i].celda}`}>{n}</td>
              ))}
              <td className={`px-1 py-2.5 text-center text-sm font-bold tabular-nums sm:px-5 sm:text-base ${COLOR_TOTAL.celda}`}>{totalDe(totalesDia)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

const claseAlerta = 'rounded-full bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100'

async function Contenido() {
  const ahora = await ahoraEnAcapulco()
  await vencerPedidosExpirados()

  const [indicadores, alertas, dias, delDia, pagosRevisar, reprogramar, tablero] = await Promise.all([
    indicadoresPedidos(ahora.fecha),
    alertasCatalogo(),
    proximosDias(2),
    pedidosHoyYManana(ahora.fecha),
    pagosMercadoPagoPorRevisar(),
    pedidosPorReprogramar(ahora.fecha),
    tableroEstados(ahora.fecha),
  ])
  const manana = sumarDias(ahora.fecha, 1)
  const gruposDia = [
    { titulo: 'Hoy', fecha: ahora.fecha, color: COLORES_DIA[0].encabezado, lista: delDia.filter((p) => p.fechaEntrega === ahora.fecha) },
    { titulo: 'Mañana', fecha: manana, color: COLORES_DIA[1].encabezado, lista: delDia.filter((p) => p.fechaEntrega === manana) },
  ]

  const hayAlertas =
    alertas.agotados + alertas.sinExistencias + alertas.insumosBajos + indicadores.reembolsos + indicadores.porRevisar +
    indicadores.facturasPendientes + pagosRevisar.length + reprogramar.length > 0

  return (
    <div className="space-y-6">
      {/* Tablero de estados: hoy, mañana y pasado mañana */}
      <TableroEstados fechas={tablero.fechas} conteos={tablero.conteos} cobradoHoy={indicadores.cobradoHoy} />

      {/* Alertas */}
      {hayAlertas && (
        <div className="flex flex-wrap gap-2">
          {/* Pagos de Mercado Pago que necesitan revisión: uno por pedido */}
          {pagosRevisar.map((p) => (
            <Link
              key={p.id}
              href={`/admin/pedidos/${p.id}`}
              className="rounded-full bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-800 hover:bg-red-100"
            >
              Pago de Mercado Pago por revisar · {p.folio}
            </Link>
          ))}
          {indicadores.porRevisar > 0 && (
            <Link href="/admin/pedidos?filtro=pendiente-pago" className="rounded-full bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-900 hover:bg-blue-100">
              {indicadores.porRevisar} comprobante(s) por revisar
            </Link>
          )}
          {indicadores.reembolsos > 0 && (
            <Link href="/admin/pedidos?filtro=historial" className={claseAlerta}>
              {indicadores.reembolsos} pedido(s) pendientes de reembolso
            </Link>
          )}
          {indicadores.facturasPendientes > 0 && (
            <Link href="/admin/pedidos?filtro=pagados" className={claseAlerta}>
              {indicadores.facturasPendientes} factura(s) por emitir
            </Link>
          )}
          {reprogramar.map((r) => (
            <Link
              key={r.id}
              href={`/admin/pedidos/${r.id}`}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${r.vencido ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-red-50 text-red-800 hover:bg-red-100'
                }`}
            >
              {r.vencido ? `Llamar al cliente: ${r.folio} sin reprogramar` : `${r.folio} por reprogramar`}
            </Link>
          ))}
          {alertas.agotados > 0 && (
            <Link href="/admin/productos?estado=agotados" className={claseAlerta}>
              {alertas.agotados} producto(s) agotados hoy
            </Link>
          )}
          {alertas.sinExistencias > 0 && (
            <Link href="/admin/productos?estado=sin-existencias" className={claseAlerta}>
              {alertas.sinExistencias} producto(s) sin existencias
            </Link>
          )}
          {alertas.insumosBajos > 0 && (
            <Link href="/admin/inventario?filtro=bajo-minimo" className={claseAlerta}>
              {alertas.insumosBajos} insumo(s) bajo mínimo
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Pedidos de hoy y mañana, en cualquier estado */}
        <Seccion
          titulo="Pedidos de hoy y mañana"
          accion={
            <Link href="/admin/pedidos" className="text-sm font-medium text-primario hover:underline">
              Ver todos
            </Link>
          }
        >
          <div className="space-y-8">
            {gruposDia.map((g) => (
              <div key={g.fecha} className="space-y-3">
                <p className="flex flex-wrap items-center gap-2 text-sm text-texto">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${g.color}`}>
                    {g.titulo}
                  </span>
                  <span className="font-semibold first-letter:uppercase">{fechaLarga(g.fecha)}</span>
                  <span className="text-texto-suave">{g.lista.length} pedido(s)</span>
                </p>

                {g.lista.length === 0 ? (
                  <p className="py-3 text-sm text-texto-suave">No hay pedidos.</p>
                ) : (
                  <ul className="divide-y divide-2 ">
                    {g.lista.map((p) => {
                      const cancelado = p.estadoTrabajo === 'cancelado'
                      return (
                        <li key={p.id} className="py-3 first:pt-0 last:pb-0">
                          <Link
                            href={`/admin/pedidos/${p.id}`}
                            className={`flex flex-col gap-3 rounded-xl border border-borde1 p-4 transition-colors hover:bg-fondo/60 sm:flex-row sm:items-center sm:gap-4 ${cancelado ? 'opacity-55' : ''
                              }`}
                          >
                            {/* Horario */}
                            <span className="text-xs font-semibold tabular-nums text-texto-suave sm:w-24 sm:shrink-0 sm:text-sm sm:text-texto">
                              {p.bloqueInicio}–{p.bloqueFin}
                            </span>

                            {/* Detalles */}
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="truncate text-sm text-texto">
                                <span className="font-mono font-semibold">{p.folio}</span> · {p.productos}
                              </p>
                              <p className="truncate text-xs text-texto-suave">
                                Para {p.destinatarioNombre} · {p.coloniaNombre}
                              </p>
                            </div>

                            {/* Estados */}
                            <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-col sm:items-end sm:gap-1.5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS_TRABAJO[p.estadoTrabajo].clase}`}
                              >
                                {ESTADOS_TRABAJO[p.estadoTrabajo].texto}
                              </span>
                              {p.estadoPago !== 'pagado' && (
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS_PAGO[p.estadoPago].clase}`}
                                >
                                  {ESTADOS_PAGO[p.estadoPago].texto}
                                </span>
                              )}
                            </div>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Seccion>

        {/* Cupos */}
        <Seccion
          titulo="Cupos"
          accion={
            <Link href="/admin/calendario" className="text-sm font-medium text-primario hover:underline">
              Calendario
            </Link>
          }
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-1">
            {dias.map((d, i) => (
              <div key={d.fecha} className="space-y-2">
                <p className="text-sm font-semibold text-texto first-letter:uppercase">
                  {i === 0 ? 'Hoy' : 'Mañana'} · {fechaLarga(d.fecha)}
                </p>
                {d.bloques.length === 0 ? (
                  <p className="text-sm text-texto-suave">{d.motivo}</p>
                ) : (
                  d.bloques.map((b) => {
                    const porcentaje = Math.min(100, Math.round((b.ocupados / Math.max(1, b.capacidad)) * 100))
                    const lleno = b.ocupados >= b.capacidad
                    return (
                      <div key={b.clave} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="truncate text-texto">
                            {b.inicio}–{b.fin}
                            {b.motivo === 'Cerrado para hoy' && (
                              <span className="ml-1 text-texto-suave">(cerrado)</span>
                            )}
                          </span>
                          <span
                            className={`shrink-0 tabular-nums ${lleno ? 'font-semibold text-red-700' : 'text-texto-suave'}`}
                          >
                            {b.ocupados} / {b.capacidad}
                          </span>
                        </div>
                        <div
                          className="h-2 overflow-hidden rounded-full bg-fondo"
                          role="progressbar"
                          aria-valuenow={b.ocupados}
                          aria-valuemax={b.capacidad}
                        >
                          <div
                            className={`h-full rounded-full ${lleno ? 'bg-red-600' : porcentaje >= 80 ? 'bg-amber-500' : 'bg-acento'}`}
                            style={{ width: `${porcentaje}%` }}
                          />
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            ))}
          </div>
        </Seccion>
      </div>
    </div>
  )
}

function Esqueleto() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-80 rounded-tarjeta bg-borde" />
      <div className="h-80 rounded-tarjeta bg-borde" />
    </div>
  )
}

export default function ResumenPage() {
  return (
    <div>
      <EncabezadoPagina titulo="Resumen" descripcion="Lo importante del día." />
      <Suspense fallback={<Esqueleto />}>
        <Contenido />
      </Suspense>
    </div>
  )
}