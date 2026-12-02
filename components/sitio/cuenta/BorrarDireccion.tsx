'use client'

import { useTransition } from 'react'
import { eliminarDireccion } from '@/server/acciones/cuenta/direcciones'

export function BorrarDireccion({ id, nombre }: { id: number; nombre: string }) {
  const [borrando, iniciar] = useTransition()

  function borrar() {
    if (!confirm(`¿Borrar la dirección “${nombre}”?`)) return
    iniciar(async () => {
      await eliminarDireccion(id)
    })
  }

  return (
    <button type="button" onClick={borrar} disabled={borrando} className="text-sm text-texto-suave hover:text-red-700 disabled:opacity-60">
      {borrando ? 'Borrando…' : 'Borrar'}
    </button>
  )
}