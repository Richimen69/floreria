'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { formatearPrecio } from '@/lib/utils'
import { deshacerPagoSolicitud, marcarSolicitudPagada } from '@/server/acciones/ventas/comisiones'

type Props = { id: number; nombre: string; montoCentavos: number; pagada: boolean }

export function AccionesSolicitud({ id, nombre, montoCentavos, pagada }: Props) {
  const router = useRouter()
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [guardando, iniciar] = useTransition()

  function pagar() {
    const nota = prompt(
      `Pago de ${formatearPrecio(montoCentavos)} a ${nombre}.\nAnota cómo se pagó (opcional, el vendedor lo verá), por ejemplo: “Transferencia BBVA” o “Efectivo”.`,
      '',
    )
    if (nota === null) return
    iniciar(async () => {
      const r = await marcarSolicitudPagada(id, nota)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) router.refresh()
    })
  }

  function deshacer() {
    if (!confirm(`¿Deshacer el pago de ${formatearPrecio(montoCentavos)} a ${nombre}? La solicitud vuelve a pendiente.`)) return
    iniciar(async () => {
      const r = await deshacerPagoSolicitud(id)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) router.refresh()
    })
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {pagada ? (
        <button type="button" onClick={deshacer} disabled={guardando} className="text-xs text-texto-suave hover:text-red-700 hover:underline disabled:opacity-50">
          Deshacer
        </button>
      ) : (
        <button
          type="button"
          onClick={pagar}
          disabled={guardando}
          className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-50"
        >
          {guardando ? 'Guardando…' : 'Marcar pagada'}
        </button>
      )}
      {mensaje && <p className={`text-xs ${mensaje.ok ? 'text-green-700' : 'text-red-700'}`}>{mensaje.texto}</p>}
    </div>
  )
}
