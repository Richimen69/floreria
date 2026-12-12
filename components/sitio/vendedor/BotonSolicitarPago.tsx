'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { formatearPrecio } from '@/lib/utils'
import { solicitarPago } from '@/server/acciones/ventas/vendedor'

export function BotonSolicitarPago({ montoCentavos, fechaPagoTexto }: { montoCentavos: number; fechaPagoTexto: string }) {
  const router = useRouter()
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [enviando, iniciar] = useTransition()

  function solicitar() {
    if (!confirm(`¿Solicitar el pago de ${formatearPrecio(montoCentavos)}? Se te pagará el ${fechaPagoTexto}.`)) return
    iniciar(async () => {
      const r = await solicitarPago()
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) router.refresh()
    })
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={solicitar}
        disabled={enviando}
        className="w-full rounded-full bg-primario px-6 py-3 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-60 sm:w-auto"
      >
        {enviando ? 'Enviando…' : `Solicitar pago de ${formatearPrecio(montoCentavos)}`}
      </button>
      {mensaje && <p className={`text-sm ${mensaje.ok ? 'text-green-700' : 'text-red-700'}`}>{mensaje.texto}</p>}
    </div>
  )
}
