'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { adjuntarComprobante } from '@/server/acciones/pedidos/comprobantes'

// La florería sube el comprobante que el cliente le mandó por WhatsApp o le entregó en tienda
export function AdjuntarComprobante({ pedidoId, reemplazar }: { pedidoId: number; reemplazar: boolean }) {
  const router = useRouter()
  const entrada = useRef<HTMLInputElement>(null)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [subiendo, iniciar] = useTransition()

  function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    if (!archivo) return
    if (reemplazar && !confirm('Ya hay un comprobante. ¿Quieres reemplazarlo?')) {
      e.target.value = ''
      return
    }
    const datos = new FormData()
    datos.set('comprobante', archivo)
    setMensaje(null)
    iniciar(async () => {
      const r = await adjuntarComprobante(pedidoId, datos)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (entrada.current) entrada.current.value = ''
      if (r.ok) router.refresh()
    })
  }

  return (
    <div className="space-y-1">
      <label className="inline-flex cursor-pointer items-center rounded-full border border-borde px-3 py-1.5 text-xs font-semibold text-texto hover:border-primario">
        {subiendo ? 'Subiendo…' : reemplazar ? 'Reemplazar comprobante' : 'Adjuntar comprobante'}
        <input
          ref={entrada}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={alElegir}
          disabled={subiendo}
          className="sr-only"
        />
      </label>
      {mensaje && <p className={`text-xs ${mensaje.ok ? 'text-green-700' : 'text-red-700'}`}>{mensaje.texto}</p>}
    </div>
  )
}
