'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { DesmarcarComision } from '@/components/admin/comisiones/BotonesComision'
import { formatearPrecio } from '@/lib/utils'
import { marcarComisionesPagadasPorPedido } from '@/server/acciones/ventas/comisiones'

type Fila = {
  id: number
  folio: string
  entrega: string // ya formateada
  ventaNeta: number
  comisionCentavos: number
  estado: 'por_pagar' | 'solicitada' | 'en_proceso' | 'pagada'
}

const ETIQUETAS = {
  por_pagar: { texto: 'Por pagar', clase: 'bg-amber-50 text-amber-900' },
  solicitada: { texto: 'En solicitud', clase: 'bg-sky-50 text-sky-900' },
  en_proceso: { texto: 'En proceso', clase: 'bg-fondo text-texto-suave' },
  pagada: { texto: 'Pagada', clase: 'bg-green-50 text-green-800' },
} as const

export function TablaComisiones({ filas, nombre }: { filas: Fila[]; nombre: string }) {
  const router = useRouter()
  const porPagar = filas.filter((f) => f.estado === 'por_pagar')
  // Por defecto, todas las "por pagar" vienen marcadas
  const [elegidos, setElegidos] = useState<Set<number>>(() => new Set(porPagar.map((f) => f.id)))
  const [cargando, iniciar] = useTransition()

  const totalElegido = porPagar.filter((f) => elegidos.has(f.id)).reduce((s, f) => s + f.comisionCentavos, 0)
  const todas = porPagar.length > 0 && porPagar.every((f) => elegidos.has(f.id))

  function alternar(id: number) {
    setElegidos((actual) => {
      const nuevo = new Set(actual)
      if (nuevo.has(id)) nuevo.delete(id)
      else nuevo.add(id)
      return nuevo
    })
  }

  function alternarTodas() {
    setElegidos(todas ? new Set() : new Set(porPagar.map((f) => f.id)))
  }

  function pagar() {
    const ids = porPagar.filter((f) => elegidos.has(f.id)).map((f) => f.id)
    if (ids.length === 0) return
    if (!confirm(`¿Marcar como pagadas ${ids.length} comisión(es) de ${nombre} por ${formatearPrecio(totalElegido)}?`)) return
    iniciar(async () => {
      const r = await marcarComisionesPagadasPorPedido(ids)
      alert(r.mensaje)
      router.refresh()
    })
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-texto-suave">
            <tr>
              <th className="w-10 px-4 py-2 sm:px-5">
                {porPagar.length > 0 && (
                  <input
                    type="checkbox"
                    checked={todas}
                    onChange={alternarTodas}
                    aria-label="Seleccionar todas las comisiones por pagar"
                    className="h-4 w-4 accent-primario"
                  />
                )}
              </th>
              <th className="px-2 py-2 font-medium">Pedido</th>
              <th className="px-4 py-2 font-medium">Entrega</th>
              <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">Venta</th>
              <th className="px-4 py-2 text-right font-medium">Comisión</th>
              <th className="px-4 py-2 font-medium sm:px-5">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {filas.map((f) => (
              <tr key={f.id} className={f.estado === 'por_pagar' && elegidos.has(f.id) ? 'bg-primario-suave/40' : ''}>
                <td className="px-4 py-2 sm:px-5">
                  {f.estado === 'por_pagar' && (
                    <input
                      type="checkbox"
                      checked={elegidos.has(f.id)}
                      onChange={() => alternar(f.id)}
                      aria-label={`Pagar comisión de ${f.folio}`}
                      className="h-4 w-4 accent-primario"
                    />
                  )}
                </td>
                <td className="px-2 py-2">
                  <Link href={`/admin/pedidos/${f.id}`} className="font-mono font-semibold text-texto hover:text-primario">{f.folio}</Link>
                </td>
                <td className="px-4 py-2 text-texto-suave">{f.entrega}</td>
                <td className="hidden px-4 py-2 text-right tabular-nums text-texto-suave sm:table-cell">{formatearPrecio(f.ventaNeta)}</td>
                <td className="px-4 py-2 text-right font-semibold tabular-nums text-texto">{formatearPrecio(f.comisionCentavos)}</td>
                <td className="px-4 py-2 sm:px-5">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ETIQUETAS[f.estado].clase}`}>{ETIQUETAS[f.estado].texto}</span>
                  {f.estado === 'pagada' && <span className="ml-2"><DesmarcarComision pedidoId={f.id} /></span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {porPagar.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-borde px-4 py-3 sm:px-5">
          <span className="text-sm text-texto-suave">
            Seleccionadas: <strong className="text-texto">{formatearPrecio(totalElegido)}</strong>
          </span>
          <button
            type="button"
            onClick={pagar}
            disabled={cargando || totalElegido === 0}
            className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-50"
          >
            {cargando ? 'Guardando…' : 'Marcar seleccionadas como pagadas'}
          </button>
        </div>
      )}
    </div>
  )
}