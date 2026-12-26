'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { claseInput } from '@/components/ui/Campo'
import { ajustarPuntosCliente } from '@/server/acciones/clientes/puntos'

// Dar o quitar puntos a mano desde la ficha del cliente
export function AjustePuntos({ usuarioId }: { usuarioId: string }) {
  const router = useRouter()
  const formulario = useRef<HTMLFormElement>(null)
  const [abierto, setAbierto] = useState(false)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [guardando, iniciar] = useTransition()

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    iniciar(async () => {
      const r = await ajustarPuntosCliente(usuarioId, datos)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) {
        formulario.current?.reset()
        setAbierto(false)
        router.refresh()
      }
    })
  }

  if (!abierto) {
    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={() => {
            setMensaje(null)
            setAbierto(true)
          }}
          className="text-xs font-medium text-primario hover:underline"
        >
          Dar o quitar puntos
        </button>
        {mensaje && <p className={`text-xs ${mensaje.ok ? 'text-green-700' : 'text-red-700'}`}>{mensaje.texto}</p>}
      </div>
    )
  }

  return (
    <form ref={formulario} onSubmit={enviar} className="space-y-2 rounded-xl bg-fondo p-3">
      <input name="puntos" type="number" required placeholder="Ej. 50 o -50" className={claseInput} aria-label="Puntos" />
      <input name="nota" required minLength={3} maxLength={200} placeholder="Motivo (el cliente lo verá)" className={claseInput} aria-label="Motivo" />
      <p className="text-[11px] text-texto-suave">Positivo para dar, negativo para quitar. Los que des vencen según tus Ajustes.</p>
      {mensaje && !mensaje.ok && <p className="text-xs text-red-700">{mensaje.texto}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={guardando} className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-50">
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="px-2 text-xs text-texto-suave hover:text-texto">
          Cancelar
        </button>
      </div>
    </form>
  )
}
