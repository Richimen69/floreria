'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { desmarcarComision, marcarComisionesPagadas } from '@/server/acciones/ventas/comisiones'

export function PagarComisiones({ codigoId, mes, nombre, total }: { codigoId: number; mes: string; nombre: string; total: string }) {
  const router = useRouter()
  const [cargando, iniciar] = useTransition()

  function pagar() {
    if (!confirm(`¿Marcar como pagadas las comisiones de ${nombre} por ${total}?`)) return
    iniciar(async () => {
      const r = await marcarComisionesPagadas(codigoId, mes)
      alert(r.mensaje)
      router.refresh()
    })
  }

  return (
    <button
      type="button"
      onClick={pagar}
      disabled={cargando}
      className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-60"
    >
      {cargando ? 'Guardando…' : 'Marcar como pagadas'}
    </button>
  )
}

export function DesmarcarComision({ pedidoId }: { pedidoId: number }) {
  const router = useRouter()
  const [cargando, iniciar] = useTransition()

  function desmarcar() {
    if (!confirm('¿Regresar esta comisión a "por pagar"?')) return
    iniciar(async () => {
      await desmarcarComision(pedidoId)
      router.refresh()
    })
  }

  return (
    <button type="button" onClick={desmarcar} disabled={cargando} className="text-xs text-texto-suave hover:text-red-700 disabled:opacity-60">
      Deshacer
    </button>
  )
}