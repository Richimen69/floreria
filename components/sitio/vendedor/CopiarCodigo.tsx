'use client'

import { useState } from 'react'

export function CopiarCodigo({ codigo }: { codigo: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(codigo)
        setCopiado(true)
        setTimeout(() => setCopiado(false), 1500)
      }}
      className="rounded-full border border-borde px-3 py-1 text-xs font-medium text-texto hover:border-primario"
    >
      {copiado ? '✓ Copiado' : 'Copiar'}
    </button>
  )
}
