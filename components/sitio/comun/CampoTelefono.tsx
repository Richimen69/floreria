'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { formatearEscritura, ladaCorta, limitarDigitos, listaPaises, separarTelefono, unirTelefono, type CountryCode } from '@/lib/telefonos'

const claseCampo =
  'w-full rounded-xl border border-borde bg-superficie px-3.5 py-2.5 text-base text-texto outline-none focus:border-primario focus:ring-4 focus:ring-primario/15 disabled:opacity-50 sm:text-sm'

type Props = {
  id: string // nombre del campo en el formulario
  etiqueta: string
  defaultValue?: string | null
  error?: string
  ayuda?: string
}

// Celular con selector de país (México por omisión). El valor viaja en un campo oculto con el nombre `id`.
export function CampoTelefono({ id, etiqueta, defaultValue, error, ayuda }: Props) {
  const inicial = separarTelefono(defaultValue)
  const [pais, setPais] = useState<CountryCode>(inicial.pais)
  const [numero, setNumero] = useState(inicial.numero.replace(/\D/g, '')) // solo dígitos
  // Los nombres y el orden de los países dependen del idioma del sistema: el servidor y el navegador
  // pueden no coincidir. Por eso la lista completa se arma solo en el navegador.
  const enNavegador = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  const paises = useMemo(() => (enNavegador ? listaPaises() : null), [enNavegador])

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-texto">{etiqueta}</label>
      <div className="flex gap-2">
        {/* Cerrado se ve "MX +52"; al abrirlo, la lista con los nombres completos */}
        <div className="relative shrink-0 rounded-xl border border-borde bg-superficie focus-within:border-primario focus-within:ring-4 focus-within:ring-primario/15">
          <span aria-hidden className="pointer-events-none flex h-full items-center gap-1 whitespace-nowrap pl-3 pr-2 text-base text-texto sm:text-sm">
            {ladaCorta(pais)}
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-texto-suave">
              <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.06l3.71-3.83a.75.75 0 1 1 1.08 1.04l-4.25 4.39a.75.75 0 0 1-1.08 0L5.21 8.27a.75.75 0 0 1 .02-1.06Z" clipRule="evenodd" />
            </svg>
          </span>
          <select
            aria-label="País del celular"
            value={pais}
            onChange={(e) => {
              const nuevo = e.target.value as CountryCode
              setPais(nuevo)
              setNumero((n) => limitarDigitos(nuevo, n, n)) // si cambia a México, se recorta a 10
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          >
            {paises ? (
              <>
                <optgroup label="Frecuentes">
                  {paises.frecuentes.map((p) => <option key={p.pais} value={p.pais}>{p.texto}</option>)}
                </optgroup>
                <optgroup label="Todos los países">
                  {paises.resto.map((p) => <option key={p.pais} value={p.pais}>{p.texto}</option>)}
                </optgroup>
              </>
            ) : (
              <option value={pais}>{ladaCorta(pais)}</option>
            )}
          </select>
        </div>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={formatearEscritura(pais, numero)}
          onChange={(e) => setNumero((anterior) => limitarDigitos(pais, e.target.value, anterior))}
          placeholder={pais === 'MX' ? '10 dígitos' : 'Número sin la lada del país'}
          className={claseCampo}
        />
      </div>
      <input type="hidden" name={id} value={unirTelefono(pais, numero)} />
      {error ? <p className="text-xs text-red-700">{error}</p> : ayuda && <p className="text-xs text-texto-suave">{ayuda}</p>}
    </div>
  )
}