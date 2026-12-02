'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useDiseno } from '@/components/sitio/producto/DisenoProducto'
import { carrito } from '@/lib/carrito'

type Props = {
  productoId: number
  disponible: boolean
  textoNoDisponible?: string
  grande?: boolean
  eligeDiseno?: boolean
  slug?: string
}

export function BotonAgregar({
  productoId,
  disponible,
  textoNoDisponible = 'No disponible',
  grande = false,
  eligeDiseno = false,
  slug,
}: Props) {
  const diseno = useDiseno()
  const [agregado, setAgregado] = useState(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [])

  const esLinkDiseno = Boolean(eligeDiseno && !diseno && disponible && slug)
  const faltaDiseno = eligeDiseno && !diseno?.elegido
  const deshabilitado = !esLinkDiseno && (!disponible || faltaDiseno)

  const clasesBase = [
    'group relative inline-flex items-center justify-center overflow-hidden rounded-full font-semibold select-none',
    'transition-all duration-300 ease-out',
    grande ? 'flex-1 px-6 py-3.5 text-sm' : 'mt-2 px-4 py-2 text-sm',
  ].join(' ')

  const clasesInteractivas = deshabilitado
    ? 'cursor-not-allowed bg-borde text-texto-suave opacity-80'
    : agregado
      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25 scale-[1.02]'
      : 'bg-primario text-sobre-primario shadow-sm hover:bg-primario-oscuro hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primario/30 active:translate-y-0 active:scale-95'

  // Brillo diagonal que cruza el botón en hover
  const brilloHover = !deshabilitado && !agregado && (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -translate-x-full -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
    />
  )

  // Fuera de la página del producto (tarjetas, sugerencias): llevar a elegir el diseño
  if (esLinkDiseno && slug) {
    return (
      <Link href={`/producto/${slug}`} className={`${clasesBase} ${clasesInteractivas}`}>
        {brilloHover}
        <span className="relative z-10 flex items-center gap-1.5">
          <span>Elegir diseño</span>
          <svg
            className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
          </svg>
        </span>
      </Link>
    )
  }

  function agregar() {
    if (deshabilitado) return
    carrito.agregar(productoId, 1, eligeDiseno ? (diseno?.elegido ?? null) : null)
    setAgregado(true)

    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => setAgregado(false), 1600)
  }

  const textoNormal = !disponible
    ? textoNoDisponible
    : faltaDiseno
      ? 'Elige un diseño'
      : grande
        ? 'Agregar al carrito'
        : 'Agregar'

  return (
    <button
      type="button"
      disabled={deshabilitado}
      onClick={agregar}
      className={`cursor-pointer ${clasesBase} ${clasesInteractivas}`}
    >
      {brilloHover}

      {/* Estado normal (se desliza hacia arriba al agregar) */}
      <span
        className={`relative z-10 flex items-center gap-2 transition-all duration-300 ${
          agregado ? '-translate-y-7 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        {!deshabilitado && (
          <svg
            className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"
            />
          </svg>
        )}
        <span>{textoNormal}</span>
      </span>

      {/* Estado "Agregado" (entra desde abajo con check) */}
      <span
        aria-hidden={!agregado}
        className={`absolute inset-0 z-10 flex items-center justify-center gap-1.5 transition-all duration-300 ${
          agregado ? 'translate-y-0 opacity-100' : 'translate-y-7 opacity-0'
        }`}
      >
        <svg
          className={`h-4 w-4 transition-transform duration-300 delay-75 ${
            agregado ? 'scale-100' : 'scale-50'
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
        <span>Agregado</span>
      </span>
    </button>
  )
}