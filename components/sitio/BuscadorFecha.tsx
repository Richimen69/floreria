'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { carrito } from '@/lib/carrito'

type Props = { fecha: string | null; hoy: string; maxima: string }

export function BuscadorFecha({ fecha, hoy, maxima }: Props) {
  const router = useRouter()
  const [valor, setValor] = useState(fecha ?? '')

  function buscar(e: React.FormEvent) {
    e.preventDefault()
    if (!valor) return
    carrito.elegirEntrega(valor, null) // en el checkout ya aparece esta fecha
    router.push(`/catalogo?fecha=${valor}`, { scroll: false })
  }

  function quitar() {
    setValor('')
    router.push('/catalogo', { scroll: false })
  }

  return (
    <form
      onSubmit={buscar}
      className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4 shadow-sm sm:flex-row sm:items-end sm:p-5"
    >
      <div className="flex-1 space-y-1.5">
        <label htmlFor="fecha-catalogo" className="block text-sm font-semibold text-texto">
          ¿Para cuándo lo quieres?
        </label>
        <input
          id="fecha-catalogo"
          type="date"
          value={valor}
          min={hoy}
          max={maxima}
          onChange={(e) => setValor(e.target.value)}
          className="w-full rounded-xl border border-borde bg-superficie px-3.5 py-2.5 text-base text-texto outline-none focus:border-primario focus:ring-4 focus:ring-primario/15 sm:text-sm"
        />
      </div>
      <button
        type="submit"
        className="rounded-full bg-primario px-8 py-3 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed transition-colors"
      >
        Ver disponibles
      </button>
      {fecha && (
        <button type="button" onClick={quitar} className="text-sm font-medium text-texto-suave hover:text-primario cursor-pointer">
          Ver todo
        </button>
      )}
    </form>
  )
}