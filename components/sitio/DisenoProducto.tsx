'use client'

import Image from 'next/image'
import { createContext, useContext, useState } from 'react'

type Contexto = { elegido: string | null; elegir: (url: string) => void }

const ContextoDiseno = createContext<Contexto | null>(null)

export function ProveedorDiseno({ children }: { children: React.ReactNode }) {
  const [elegido, setElegido] = useState<string | null>(null)
  return <ContextoDiseno.Provider value={{ elegido, elegir: setElegido }}>{children}</ContextoDiseno.Provider>
}

// null si el componente no está dentro de un ProveedorDiseno (por ejemplo, en una tarjeta del catálogo)
export function useDiseno() {
  return useContext(ContextoDiseno)
}

export function SelectorDiseno({ disenos }: { disenos: { url: string; nombre: string }[] }) {
  const ctx = useDiseno()
  if (!ctx) return null
  const actual = disenos.find((d) => d.url === ctx.elegido)

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-texto">
        Elige tu diseño{actual && <span className="font-normal text-texto-suave"> · {actual.nombre}</span>}
      </legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
        {disenos.map((d) => {
          const marcado = d.url === ctx.elegido
          return (
            <button
              key={d.url}
              type="button"
              onClick={() => ctx.elegir(d.url)}
              aria-pressed={marcado}
              aria-label={d.nombre}
              className={`space-y-1 rounded-xl p-1 text-left ring-2 transition ${
                marcado ? 'bg-primario-suave ring-primario' : 'ring-transparent hover:ring-borde'
              }`}
            >
              <span className="relative block aspect-square overflow-hidden rounded-lg bg-primario-suave">
                <Image src={d.url} alt="" fill sizes="80px" className="object-cover" />
                {marcado && (
                  <span className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-primario text-xs text-sobre-primario">✓</span>
                )}
              </span>
              <span className="block truncate px-0.5 text-[11px] text-texto">{d.nombre}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}