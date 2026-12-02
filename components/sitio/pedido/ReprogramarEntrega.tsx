'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { reprogramarPedido } from '@/server/acciones/pedidos/reprogramacion'
import type { OpcionFecha } from '@/server/reprogramacion'

type Props = { token: string; fechas: OpcionFecha[]; hoy: string }

const formato = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

export function ReprogramarEntrega({ token, fechas, hoy }: Props) {
  const router = useRouter()
  const primera = fechas.find((f) => f.disponible)?.fecha ?? null
  const [fecha, setFecha] = useState<string | null>(primera)
  const [bloque, setBloque] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [guardando, iniciar] = useTransition()

  const elegida = fechas.find((f) => f.fecha === fecha)
  const nombreDia = (f: string) => {
    const texto = formato.format(new Date(`${f}T12:00:00Z`))
    return f === hoy ? `Hoy, ${texto}` : texto
  }

  function confirmar() {
    if (!fecha || !bloque) return
    setMensaje(null)
    iniciar(async () => {
      const r = await reprogramarPedido(token, fecha, bloque)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) router.refresh()
      else router.refresh() // por si cambió el cupo, mostrar las franjas actualizadas
    })
  }

  if (!primera) {
    return <p className="text-sm text-red-900">Por ahora no hay franjas disponibles en el plazo para reprogramar. Escríbenos por WhatsApp y lo resolvemos.</p>
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-texto">1. Elige el día</p>
        <div className="flex flex-wrap gap-2">
          {fechas.map((f) => (
            <button
              key={f.fecha}
              type="button"
              disabled={!f.disponible}
              title={f.motivo ?? undefined}
              onClick={() => { setFecha(f.fecha); setBloque(null) }}
              aria-pressed={fecha === f.fecha}
              className={`rounded-full border px-4 py-2 text-sm capitalize transition-colors ${
                fecha === f.fecha
                  ? 'border-primario bg-primario text-sobre-primario'
                  : f.disponible
                    ? 'border-borde bg-superficie text-texto hover:border-primario/50'
                    : 'cursor-not-allowed border-transparent bg-fondo text-texto-suave line-through'
              }`}
            >
              {nombreDia(f.fecha)}
            </button>
          ))}
        </div>
      </div>

      {elegida && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-texto">2. Elige la franja</p>
          <div className="flex flex-wrap gap-2">
            {elegida.bloques.map((b) => (
              <button
                key={b.clave}
                type="button"
                disabled={!b.disponible}
                title={b.motivo ?? undefined}
                onClick={() => setBloque(b.clave)}
                aria-pressed={bloque === b.clave}
                className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                  bloque === b.clave
                    ? 'border-primario bg-primario text-sobre-primario'
                    : b.disponible
                      ? 'border-borde bg-superficie text-texto hover:border-primario/50'
                      : 'cursor-not-allowed border-transparent bg-fondo text-texto-suave line-through'
                }`}
              >
                {b.inicio} – {b.fin}
              </button>
            ))}
          </div>
        </div>
      )}

      {mensaje && (
        <p role="alert" className={`text-sm font-semibold ${mensaje.ok ? 'text-green-700' : 'text-red-700'}`}>{mensaje.texto}</p>
      )}

      <button
        type="button"
        onClick={confirmar}
        disabled={!fecha || !bloque || guardando}
        className="w-full rounded-full bg-primario px-6 py-3 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-50 cursor-pointer"
      >
        {guardando ? 'Guardando…' : 'Confirmar nueva entrega'}
      </button>
    </div>
  )
}