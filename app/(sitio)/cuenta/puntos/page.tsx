import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { fechaLarga } from '@/lib/fechas'
import { obtenerSesion } from '@/lib/permisos'
import { TIPOS_MOVIMIENTO, reglasDe } from '@/lib/puntos'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { movimientosDe, saldoPuntos } from '@/server/puntos'

export const metadata: Metadata = { title: 'Mis puntos', robots: { index: false } }

const formatoFecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' })

async function Contenido() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/cuenta/entrar?volver=/cuenta/puntos')

  // El saldo primero: de paso registra los puntos que ya vencieron
  const saldo = await saldoPuntos(sesion.user.id)
  const [movimientos, ajustes] = await Promise.all([movimientosDe(sesion.user.id), obtenerAjustes()])
  const reglas = reglasDe(ajustes)

  if (!reglas.activo && movimientos.length === 0) {
    return (
      <div className="rounded-tarjeta border-2 border-dashed border-borde px-6 py-12 text-center">
        <p className="font-titulos text-xl text-texto">Por ahora no tenemos programa de puntos</p>
      </div>
    )
  }

  // Próximos vencimientos: puntos sin usar agrupados por fecha
  const porVencer = new Map<string, number>()
  for (const m of movimientos) {
    if (m.disponibles > 0 && m.venceEn) porVencer.set(m.venceEn, (porVencer.get(m.venceEn) ?? 0) + m.disponibles)
  }
  const vencimientos = [...porVencer].sort(([a], [b]) => a.localeCompare(b)).slice(0, 3)

  return (
    <div className="space-y-8">
      <section className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-5">
        <p className="text-sm text-texto-suave">Tienes</p>
        <p className="font-titulos text-4xl font-semibold tabular-nums text-texto">
          {saldo} <span className="text-xl font-normal text-texto-suave">puntos</span>
        </p>
        <p className="text-sm text-texto-suave">Equivalen a ${saldo} para tus próximas compras.</p>
        {reglas.activo && saldo < reglas.minimo && (
          <p className="text-sm text-texto">Te faltan {reglas.minimo - saldo} puntos para poder usarlos.</p>
        )}
        {vencimientos.length > 0 && (
          <div className="rounded-xl bg-fondo p-3 text-xs text-texto-suave">
            {vencimientos.map(([fecha, puntos]) => (
              <p key={fecha}>
                {puntos} puntos vencen el {fechaLarga(fecha)}
              </p>
            ))}
          </div>
        )}
        {reglas.activo && (
          <Link href="/catalogo" className="inline-block rounded-full bg-primario px-5 py-2.5 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro">
            Usar mis puntos
          </Link>
        )}
      </section>

      {reglas.activo && (
        <section className="space-y-2 text-sm text-texto-suave">
          <h2 className="font-titulos text-xl font-semibold text-texto">¿Cómo funcionan?</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Ganas el <strong className="text-texto">{reglas.porcentaje}%</strong> de lo que pagas por tus productos (sin envío), cuando tu pedido se entrega.</li>
            <li>Cada punto vale <strong className="text-texto">$1</strong>.</li>
            <li>
              Los usas al pagar en el checkout, desde que juntas <strong className="text-texto">{reglas.minimo}</strong> puntos y hasta el{' '}
              <strong className="text-texto">{reglas.usoMaxPorcentaje}%</strong> del pedido.
            </li>
            <li>Vencen <strong className="text-texto">{reglas.vigenciaMeses} meses</strong> después de ganarlos; se usan primero los más antiguos.</li>
            <li>Si un pedido se cancela, te regresamos los puntos que usaste en él.</li>
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-titulos text-xl font-semibold text-texto">Historial</h2>
        {movimientos.length === 0 ? (
          <p className="rounded-tarjeta border-2 border-dashed border-borde p-8 text-center text-sm text-texto-suave">
            Aún no tienes movimientos. Ganarás tus primeros puntos cuando recibas tu próximo pedido.
          </p>
        ) : (
          <ul className="divide-y divide-borde overflow-hidden rounded-tarjeta border border-borde bg-superficie">
            {movimientos.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="text-texto">{TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo}</p>
                  <p className="truncate text-xs text-texto-suave">
                    {formatoFecha.format(m.creadoEn)}
                    {m.nota && ` · ${m.nota}`}
                  </p>
                </div>
                <span className={`shrink-0 font-semibold tabular-nums ${m.puntos > 0 ? 'text-green-700' : 'text-texto-suave'}`}>
                  {m.puntos > 0 ? `+${m.puntos}` : m.puntos}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default function MisPuntosPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 sm:px-6 sm:pt-12">
      <h1 className="mb-6 font-titulos text-3xl font-semibold text-texto sm:text-4xl">Mis puntos</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-tarjeta bg-borde" />}>
        <Contenido />
      </Suspense>
    </div>
  )
}
