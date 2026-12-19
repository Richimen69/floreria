'use client'

import { useState, useTransition } from 'react'
import { comprimirFoto } from '@/lib/comprimir-foto'
import { CampoFoto } from '@/components/sitio/entrega/CampoFoto'
import { guardarEntregaAdmin } from '@/server/acciones/pedidos/entregas'

export type DatosEntrega = { recibio: string; parentesco: string; nota: string }

type Props = {
  pedidoId: number
  parentescos: Record<string, string>
  destinatarioNombre: string
  inicial: DatosEntrega | null // con datos = corregir una entrega ya registrada
  tieneFoto: boolean
  onTerminar: (r: { ok: boolean; mensaje: string } | null) => void
}

export function FormEntregaAdmin({ pedidoId, parentescos, destinatarioNombre, inicial, tieneFoto, onTerminar }: Props) {
  const corrigiendo = inicial !== null
  const [recibio, setRecibio] = useState(inicial?.recibio ?? '')
  const [parentesco, setParentesco] = useState(inicial?.parentesco ?? '')
  const [nota, setNota] = useState(inicial?.nota ?? '')
  const [foto, setFoto] = useState<File | null>(null)
  const [vista, setVista] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, iniciar] = useTransition()

  function elegirParentesco(valor: string) {
    setParentesco(valor)
    if (valor === 'destinatario' && !recibio.trim()) setRecibio(destinatarioNombre)
  }

  async function elegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const original = e.target.files?.[0]
    e.target.value = ''
    if (!original) return
    const comprimida = await comprimirFoto(original)
    setFoto(comprimida)
    setVista(URL.createObjectURL(comprimida))
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData()
    datos.set('recibio', recibio)
    datos.set('parentesco', parentesco)
    datos.set('notaEntrega', nota)
    if (foto) datos.set('foto', foto)
    setError(null)
    iniciar(async () => {
      const r = await guardarEntregaAdmin(pedidoId, datos)
      if (r.ok) onTerminar(r)
      else setError(r.mensaje)
    })
  }

  return (
    <form onSubmit={enviar} className="space-y-3 rounded-xl border border-green-200 bg-green-50/50 p-3">
      <p className="text-sm font-semibold text-texto">{corrigiendo ? 'Corregir datos de la entrega' : 'Registrar entrega'}</p>

      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-xs font-semibold text-texto">¿Quién recibió?</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {Object.entries(parentescos).map(([valor, texto]) => (
            <label
              key={valor}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-borde bg-superficie p-2 text-xs has-checked:border-green-600 has-checked:bg-green-50"
            >
              <input
                type="radio"
                name="parentesco"
                value={valor}
                checked={parentesco === valor}
                onChange={() => elegirParentesco(valor)}
                className="h-3.5 w-3.5 accent-green-600"
              />
              {texto}
            </label>
          ))}
        </div>
      </fieldset>

      <input
        value={recibio}
        onChange={(e) => setRecibio(e.target.value)}
        placeholder="Nombre de quien recibió"
        maxLength={80}
        autoComplete="off"
        className="w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm text-texto outline-none focus:border-primario"
      />
      <textarea
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        rows={2}
        maxLength={300}
        placeholder="Notas (opcional). El cliente las verá"
        className="w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm text-texto outline-none focus:border-primario"
      />

      <CampoFoto
        vista={vista}
        onElegir={elegirFoto}
        titulo={corrigiendo && tieneFoto ? 'Ya hay foto. Sube otra solo si quieres reemplazarla' : 'Foto de la entrega (opcional)'}
      />

      {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-800">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={guardando || !parentesco || recibio.trim().length < 2}
          className="rounded-full bg-green-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {guardando ? 'Guardando…' : corrigiendo ? 'Guardar cambios' : 'Confirmar entrega'}
        </button>
        <button type="button" disabled={guardando} onClick={() => onTerminar(null)} className="px-3 py-2 text-sm text-texto-suave hover:text-texto">
          Cancelar
        </button>
      </div>
    </form>
  )
}
