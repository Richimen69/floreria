'use client'

import Image from 'next/image'
import { ViewTransition, useCallback, useState } from 'react'
import { useDiseno } from '@/components/sitio/producto/DisenoProducto'
import { VisorImagenes } from '@/components/sitio/comun/VisorImagenes'
import { ImagenCarga } from '@/components/sitio/comun/ImagenCarga'

type Elemento = { tipo: 'imagen'; url: string } | { tipo: 'video'; url: string; poster: string | null }

type Props = {
  id: number
  imagenes: string[]
  nombre: string
  video?: { url: string; poster: string | null } | null
  eligeDiseno?: boolean
}

export function GaleriaProducto({ id, imagenes, nombre, video, eligeDiseno = false }: Props) {
  const diseno = useDiseno()
  const elementos: Elemento[] = [
    ...imagenes.map((url) => ({ tipo: 'imagen' as const, url })),
    ...(video ? [{ tipo: 'video' as const, url: video.url, poster: video.poster }] : []),
  ]
  const [actual, setActual] = useState(0)
  const [visor, setVisor] = useState(false)
  const cerrarVisor = useCallback(() => setVisor(false), [])

  // Si se elige un diseño desde el selector, mostrar esa foto (patrón de React para ajustar estado al cambiar un valor)
  const elegido = diseno?.elegido ?? null
  const [ultimoElegido, setUltimoElegido] = useState(elegido)
  if (elegido !== ultimoElegido) {
    setUltimoElegido(elegido)
    const indice = elementos.findIndex((e) => e.url === elegido)
    if (indice >= 0) setActual(indice)
  }

  function ver(i: number) {
    setActual(i)
    // En productos con diseño, tocar una foto del álbum también la elige
    const el = elementos[i]
    if (eligeDiseno && diseno && el.tipo === 'imagen') diseno.elegir(el.url)
  }

  if (elementos.length === 0) {
    return <div className="aspect-square rounded-tarjeta bg-primario-suave" />
  }

  const seleccionado = elementos[Math.min(actual, elementos.length - 1)]

  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-tarjeta bg-primario-suave">
        {seleccionado.tipo === 'imagen' ? (
          <button
            type="button"
            onClick={() => setVisor(true)}
            aria-label="Ver foto en grande"
            className="absolute inset-0 cursor-zoom-in"
          >
            <ViewTransition name={`foto-producto-${id}`} share="foto-producto">
              {/* La primera foto se muestra de inmediato; al cambiar de foto, la nueva pulsa mientras carga */}
              <ImagenCarga
                key={seleccionado.url}
                src={seleccionado.url}
                alt={nombre}
                fill
                priority={actual === 0}
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
              />
            </ViewTransition>
            <span className="pointer-events-none absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden>
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
            </span>
          </button>
        ) : (
          <video
            key={seleccionado.url}
            src={seleccionado.url}
            poster={seleccionado.poster ?? undefined}
            autoPlay
            muted
            loop
            playsInline
            aria-label={`Video de ${nombre}`}
            className="h-full w-full object-cover"
          />
        )}
      </div>

      {elementos.length > 1 && (
        <div className="grid grid-cols-5 gap-2">
          {elementos.map((el, i) => (
            <button
              key={el.url}
              type="button"
              onClick={() => ver(i)}
              aria-label={el.tipo === 'video' ? 'Ver video' : `Ver foto ${i + 1}`}
              className={`relative aspect-square overflow-hidden rounded-xl ring-2 transition ${
                i === actual ? 'ring-primario' : 'ring-transparent opacity-70 hover:opacity-100'
              }`}
            >
              {el.tipo === 'imagen' ? (
                <ImagenCarga src={el.url} alt="" fill sizes="20vw" className="object-cover" />
              ) : (
                <>
                  {el.poster ? (
                    <Image src={el.poster} alt="" fill sizes="20vw" className="object-cover" />
                  ) : (
                    <span className="absolute inset-0 bg-texto/20" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white">
                      <svg viewBox="0 0 24 24" fill="currentColor" className="ml-0.5 h-4 w-4" aria-hidden>
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  </span>
                </>
              )}
            </button>
          ))}
        </div>
      )}

      {visor && seleccionado.tipo === 'imagen' && (
        <VisorImagenes
          imagenes={imagenes}
          nombre={nombre}
          inicial={Math.max(0, imagenes.indexOf(seleccionado.url))}
          onCerrar={cerrarVisor}
        />
      )}
    </div>
  )
}