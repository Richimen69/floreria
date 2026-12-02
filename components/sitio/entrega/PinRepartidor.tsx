'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { entrarRepartidor } from '@/server/acciones/pedidos/entregas'

export function PinRepartidor() {
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [entrando, iniciar] = useTransition()

  function entrar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    iniciar(async () => {
      const r = await entrarRepartidor(pin)
      if (r.ok) router.refresh()
      else {
        setError(r.mensaje)
        setPin('')
      }
    })
  }

  return (
    <form onSubmit={entrar} className="space-y-4 rounded-tarjeta border border-borde bg-superficie p-6 text-center">
      <p className="font-titulos text-2xl font-semibold text-texto">PIN de repartidor</p>
      <p className="text-sm text-texto-suave">Escríbelo una vez y quedarás dentro por 12 horas.</p>
      <input
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
        type="password"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        className="mx-auto block w-48 rounded-xl border border-borde bg-white px-4 py-3 text-center text-2xl tracking-[0.5em] text-texto outline-none focus:border-primario"
      />
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={pin.length < 4 || entrando}
        className="w-full rounded-full bg-primario px-6 py-4 text-base font-semibold text-sobre-primario disabled:opacity-50"
      >
        {entrando ? 'Revisando…' : 'Entrar'}
      </button>
    </form>
  )
}