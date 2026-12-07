'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ImagenCarga } from '@/components/sitio/comun/ImagenCarga'

type Props = {
  imagenes: string[]
  nombre: string
  inicial?: number
  onCerrar: () => void
}

// Visor a pantalla completa: flechas, deslizar en celular, Esc para cerrar
export function VisorImagenes({ imagenes, nombre, inicial = 0, onCerrar }: Props) {
  const [actual, setActual] = useState(Math.min(Math.max(inicial, 0), imagenes.length - 1))
  const cerrar = useRef<HTMLButtonElement>(null)
  const toqueX = useRef<number | null>(null)
  const varias = imagenes.length > 1

  const anterior = () => setActual((i) => (i - 1 + imagenes.length) % imagenes.length)
  const siguiente = () => setActual((i) => (i + 1) % imagenes.length)

  useEffect(() => {
    cerrar.current?.focus()
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
      if (e.key === 'ArrowLeft') setActual((i) => (i - 1 + imagenes.length) % imagenes.length)
      if (e.key === 'ArrowRight') setActual((i) => (i + 1) % imagenes.length)
    }
    document.addEventListener('keydown', alPresionar)
    const overflowPrevio = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alPresionar)
      document.body.style.overflow = overflowPrevio
    }
  }, [imagenes.length, onCerrar])

  if (imagenes.length === 0) return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Fotos de ${nombre}`}
      className="fixed inset-0 z-[100] flex flex-col bg-black/95"
      onClick={onCerrar}
      onTouchStart={(e) => {
        toqueX.current = e.touches[0].clientX
      }}
      onTouchEnd={(e) => {
        if (toqueX.current === null || !varias) return
        const delta = e.changedTouches[0].clientX - toqueX.current
        toqueX.current = null
        if (delta > 50) anterior()
        if (delta < -50) siguiente()
      }}
    >
      {/* Barra superior */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <span className="text-sm tabular-nums opacity-80">{varias ? `${actual + 1} / ${imagenes.length}` : ''}</span>
        <button
          ref={cerrar}
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-2xl leading-none hover:bg-white/20"
        >
          ×
        </button>
      </div>

      {/* Foto */}
      <div className="relative flex-1">
        <div className="absolute inset-0" onClick={(e) => e.stopPropagation()}>
          <ImagenCarga
            key={imagenes[actual]}
            src={imagenes[actual]}
            alt={`${nombre}, foto ${actual + 1}`}
            fill
            sizes="100vw"
            className="object-contain"
            fondo="oscuro"
          />
        </div>

        {varias && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                anterior()
              }}
              aria-label="Foto anterior"
              className="absolute top-1/2 left-2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-2xl text-white hover:bg-white/25 sm:left-4"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                siguiente()
              }}
              aria-label="Foto siguiente"
              className="absolute top-1/2 right-2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-2xl text-white hover:bg-white/25 sm:right-4"
            >
              ›
            </button>
          </>
        )}
      </div>

      {/* Miniaturas */}
      {varias && (
        <div className="flex justify-center gap-2 overflow-x-auto px-4 py-3" onClick={(e) => e.stopPropagation()}>
          {imagenes.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setActual(i)}
              aria-label={`Ver foto ${i + 1}`}
              className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg ring-2 transition ${
                i === actual ? 'ring-white' : 'ring-transparent opacity-50 hover:opacity-100'
              }`}
            >
              <ImagenCarga src={url} alt="" fill sizes="56px" className="object-cover" fondo="oscuro" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  )
}
