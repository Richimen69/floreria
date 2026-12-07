'use client'

import { useCallback, useState } from 'react'
import { VisorImagenes } from '@/components/sitio/comun/VisorImagenes'

// Botón de lupa sobre la foto de una tarjeta del catálogo
export function AmpliarFotos({ imagenes, nombre }: { imagenes: string[]; nombre: string }) {
  const [abierto, setAbierto] = useState(false)
  const cerrar = useCallback(() => setAbierto(false), [])

  if (imagenes.length === 0) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label={`Ver fotos de ${nombre} en grande`}
        className="absolute top-2 right-2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden>
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
        </svg>
      </button>
      {abierto && <VisorImagenes imagenes={imagenes} nombre={nombre} onCerrar={cerrar} />}
    </>
  )
}
