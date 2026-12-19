import type { Metadata } from 'next'
import Link from 'next/link'
import { Fragment, Suspense } from 'react'
import { CopiarCodigo } from '@/components/sitio/vendedor/CopiarCodigo'
import { BotonSolicitarPago } from '@/components/sitio/vendedor/BotonSolicitarPago'
import { DatosBancarios } from '@/components/sitio/vendedor/DatosBancarios'
import { ESTADOS_COMISION, proximoDiaDePago } from '@/lib/comisiones'
import { fechaCorta, fechaLarga, hoyEnAcapulco } from '@/lib/fechas'
import { ESTADOS_TRABAJO } from '@/lib/pedidos'
import { requireVendedor } from '@/lib/permisos'
import { urlTemporalPrivada } from '@/lib/r2'
import { formatearPrecio } from '@/lib/utils'
import { cuentaDeVendedor, resumenVendedor } from '@/server/consultas/ventas/vendedor'

export const metadata: Metadata = { title: 'Portal de vendedor', robots: { index: false } }

const formatoFecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' })

function Saldo({ titulo, valor, ayuda, tono }: { titulo: string; valor: number; ayuda: string; tono?: string }) {
  return (
    <div className="rounded-tarjeta border border-borde bg-superficie p-4">
      <p className="text-sm text-texto-suave">{titulo}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tono ?? 'text-texto'}`}>{formatearPrecio(valor)}</p>
      <p className="mt-1 text-xs text-texto-suave">{ayuda}</p>
    </div>
  )
}

async function Contenido() {
  const { sesion, codigo } = await requireVendedor()
  const [{ pedidos, solicitudes: lista, saldo }, cuenta] = await Promise.all([resumenVendedor(codigo.id), cuentaDeVendedor(sesion.user.id)])
  // Liga temporal (privada) a cada comprobante de pago
  const solicitudes = await Promise.all(
    lista.map(async (s) => ({ ...s, comprobanteUrl: s.comprobanteKey ? await urlTemporalPrivada(s.comprobanteKey) : null })),
  )
  const fechaPago = fechaLarga(proximoDiaDePago(hoyEnAcapulco()))

  return (
    <div className="space-y-8">
      {/* Código */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-tarjeta border border-borde bg-superficie p-5">
        <div>
          <p className="text-sm text-texto-suave">Hola, {sesion.user.name}. Tu código es</p>
          <div className="mt-1 flex items-center gap-3">
            <span className="font-mono text-2xl font-semibold tracking-wide text-texto">{codigo.codigo}</span>
            <CopiarCodigo codigo={codigo.codigo} />
          </div>
          {!codigo.activo && <p className="mt-1 text-xs text-red-700">Tu código está desactivado; consulta con la florería.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/vendedor/guia" className="rounded-full border border-borde px-5 py-2.5 text-sm font-semibold text-texto hover:border-primario">
            ¿Cómo funciona?
          </Link>
          <Link href="/catalogo" className="rounded-full bg-primario px-5 py-2.5 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro">
            Hacer un pedido
          </Link>
        </div>
      </section>

      {/* Bienvenida para vendedores nuevos */}
      {!cuenta && pedidos.length === 0 && (
        <section className="space-y-2 rounded-tarjeta border-2 border-primario-suave bg-primario-suave/40 p-5">
          <p className="font-titulos text-lg font-semibold text-texto">¡Bienvenido a tu portal!</p>
          <p className="text-sm text-texto">
            Aquí ves los pedidos que se hacen con tu código, cuánto llevas ganado y pides el pago de tus comisiones. Te explicamos todo en 2 minutos.
          </p>
          <Link href="/vendedor/guia" className="inline-block rounded-full bg-primario px-5 py-2.5 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro">
            Ver la guía
          </Link>
        </section>
      )}

      {/* Saldo */}
      <section className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Saldo titulo="Disponible" valor={saldo.disponible} ayuda="Pedidos ya entregados" tono="text-amber-700" />
          <Saldo titulo="Solicitado" valor={saldo.solicitada} ayuda="Esperando su día de pago" />
          <Saldo titulo="En proceso" valor={saldo.enProceso} ayuda="Pedidos aún sin entregar" />
          <Saldo titulo="Pagado" valor={saldo.pagada} ayuda="Total histórico" tono="text-green-700" />
        </div>
        {saldo.disponible > 0 && !cuenta ? (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Tienes {formatearPrecio(saldo.disponible)} disponibles. Para solicitar tu pago, primero captura{' '}
            <a href="#datos-pago" className="font-semibold underline">tus datos para recibir pagos</a>.
          </p>
        ) : saldo.disponible > 0 ? (
          <BotonSolicitarPago montoCentavos={saldo.disponible} fechaPagoTexto={fechaPago} />
        ) : (
          <p className="text-sm text-texto-suave">
            Cuando un pedido con tu código se entregue, su comisión aparecerá como disponible para que solicites tu pago.
          </p>
        )}
        <p className="text-xs text-texto-suave">
          Los pagos se hacen el 15 y el último día de cada mes. Lo que solicites hasta el 15 se paga ese día; después, a fin de mes.
        </p>
      </section>

      {/* Datos bancarios */}
      <section id="datos-pago" className="scroll-mt-24 space-y-3">
        <h2 className="font-titulos text-xl font-semibold text-texto">Tus datos para recibir pagos</h2>
        <DatosBancarios cuenta={cuenta} />
      </section>

      {/* Solicitudes */}
      {solicitudes.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-titulos text-xl font-semibold text-texto">Tus pagos</h2>
          <ul className="divide-y divide-borde overflow-hidden rounded-tarjeta border border-borde bg-superficie">
            {solicitudes.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold text-texto">{formatearPrecio(s.montoCentavos)}</p>
                  <p className="text-xs text-texto-suave">
                    Solicitado el {formatoFecha.format(s.solicitadaEn)}
                    {s.estado === 'pagada' && s.pagadaEn
                      ? ` · Pagado el ${formatoFecha.format(s.pagadaEn)}${s.nota ? ` · ${s.nota}` : ''}`
                      : ` · Se paga el ${fechaLarga(s.fechaPago)}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {s.estado === 'pagada' && s.comprobanteUrl && (
                    <a href={s.comprobanteUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-primario hover:underline">
                      Ver comprobante
                    </a>
                  )}
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.estado === 'pagada' ? ESTADOS_COMISION.pagada.clase : ESTADOS_COMISION.solicitada.clase}`}>
                    {s.estado === 'pagada' ? 'Pagado' : 'Solicitado'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Pedidos */}
      <section className="space-y-3">
        <h2 className="font-titulos text-xl font-semibold text-texto">Pedidos con tu código</h2>
        {pedidos.length === 0 ? (
          <p className="rounded-tarjeta border-2 border-dashed border-borde p-8 text-center text-sm text-texto-suave">
            Todavía no hay pedidos con tu código.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-tarjeta border border-borde bg-superficie">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-texto-suave">
                <tr>
                  <th className="px-4 py-2 font-medium">Pedido</th>
                  <th className="px-4 py-2 font-medium">Entrega</th>
                  <th className="hidden px-4 py-2 font-medium sm:table-cell">Estado</th>
                  <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">Total</th>
                  <th className="px-4 py-2 text-right font-medium">Comisión</th>
                  <th className="px-4 py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {pedidos.map((p) => {
                  const ec = ESTADOS_COMISION[p.estadoComision]
                  return (
                    <Fragment key={p.id}>
                    <tr className="border-t border-borde">
                      <td className="px-4 py-2 font-mono font-semibold text-texto">{p.folio}</td>
                      <td className="px-4 py-2 text-texto-suave">{fechaCorta(p.fechaEntrega)}</td>
                      <td className="hidden px-4 py-2 text-texto-suave sm:table-cell">{ESTADOS_TRABAJO[p.estadoTrabajo].texto}</td>
                      <td className="hidden px-4 py-2 text-right tabular-nums text-texto-suave sm:table-cell">{formatearPrecio(p.totalCentavos)}</td>
                      <td className={`px-4 py-2 text-right font-semibold tabular-nums ${p.estadoComision === 'cancelada' ? 'text-texto-suave line-through' : 'text-texto'}`}>
                        {formatearPrecio(p.comisionCentavos)}
                      </td>
                      <td className="px-4 py-2">
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${ec.clase}`}>{ec.texto}</span>
                      </td>
                    </tr>
                    {p.motivoCancelacion && (
                      <tr>
                        <td colSpan={6} className="px-4 pb-3 pt-0 text-xs text-red-800">
                          Motivo: {p.motivoCancelacion}. Este pedido no genera comisión.
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default function PortalVendedorPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6 sm:pt-10">
      <h1 className="mb-6 font-titulos text-3xl font-semibold text-texto sm:text-4xl">Portal de vendedor</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-tarjeta bg-borde" />}>
        <Contenido />
      </Suspense>
    </div>
  )
}
