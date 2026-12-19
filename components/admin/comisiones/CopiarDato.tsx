'use client'

import { useState } from 'react'

// Botón pequeño para copiar una CLABE o un número de tarjeta (sin espacios)
export function CopiarDato({ valor }: { valor: string }) {
  const [copiado, setCopiado] = useState(false)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1500)
    } catch {
      // El navegador no dejó copiar; el número sigue visible para copiarlo a mano
    }
  }

  return (
    <button type="button" onClick={copiar} className="rounded-full border border-borde px-2 py-0.5 text-[11px] font-medium text-texto hover:border-primario">
      {copiado ? 'Copiado' : 'Copiar'}
    </button>
  )
}
