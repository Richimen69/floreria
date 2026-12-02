'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { subirFactura } from '@/server/acciones/ventas/facturas'

const claseArchivo =
  'block w-full text-sm text-texto-suave file:mr-3 file:rounded-full file:border-0 file:bg-primario-suave file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primario-oscuro'

export function SubirFactura({ pedidoId, reemplazar }: { pedidoId: number; reemplazar: boolean }) {
  const router = useRouter()
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [subiendo, iniciar] = useTransition()

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const datos = new FormData(form)
    iniciar(async () => {
      const r = await subirFactura(pedidoId, datos)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) {
        form.reset()
        router.refresh()
      }
    })
  }

  return (
    <form onSubmit={enviar} className="space-y-3 border-t border-borde pt-4">
      <p className="text-sm font-medium text-texto">{reemplazar ? 'Reemplazar factura' : 'Subir factura emitida'}</p>
      <label className="block space-y-1 text-xs text-texto-suave">
        PDF
        <input type="file" name="pdf" accept="application/pdf" required className={claseArchivo} />
      </label>
      <label className="block space-y-1 text-xs text-texto-suave">
        XML
        <input type="file" name="xml" accept=".xml,application/xml,text/xml" required className={claseArchivo} />
      </label>
      <button
        type="submit"
        disabled={subiendo}
        className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-60"
      >
        {subiendo ? 'Subiendo…' : 'Guardar y enviar al cliente'}
      </button>
      {mensaje && <p className={`text-xs ${mensaje.ok ? 'text-green-700' : 'text-red-700'}`}>{mensaje.texto}</p>}
    </form>
  )
}