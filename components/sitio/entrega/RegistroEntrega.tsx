'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { comprimirFoto } from '@/lib/comprimir-foto'
import { registrarEntrega, registrarNoEntrega } from '@/server/acciones/pedidos/entregas'

type Props = {
  token: string
  motivos: Record<string, string>
  parentescos: Record<string, string>
  destinatarioNombre: string
}

export function RegistroEntrega({ token, motivos, parentescos, destinatarioNombre }: Props) {
  const router = useRouter()
  const [modo, setModo] = useState<'elegir' | 'entregado' | 'no_entregado'>('elegir')
  const [foto, setFoto] = useState<File | null>(null)
  const [vista, setVista] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [recibio, setRecibio] = useState('')
  const [parentesco, setParentesco] = useState('')

  function elegirParentesco(valor: string) {
    setParentesco(valor)
    // Si recibió el mismo destinatario, se llena su nombre para ahorrar tiempo
    if (valor === 'destinatario' && !recibio.trim()) setRecibio(destinatarioNombre)
  }
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [enviando, iniciar] = useTransition()

  async function elegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const original = e.target.files?.[0]
    if (!original) return
    const comprimida = await comprimirFoto(original)
    setFoto(comprimida)
    setVista(URL.createObjectURL(comprimida))
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    datos.delete('archivo')
    if (foto) datos.set('foto', foto)
    setMensaje(null)
    iniciar(async () => {
      const r = modo === 'entregado' ? await registrarEntrega(token, datos) : await registrarNoEntrega(token, datos)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) router.refresh()
    })
  }

  if (modo === 'elegir') {
    return (
      <div className="grid gap-3">
        <button type="button" onClick={() => setModo('entregado')} className="rounded-tarjeta bg-green-600 px-6 py-6 text-xl font-semibold text-white">
          ✓ Entregado
        </button>
        <button type="button" onClick={() => setModo('no_entregado')} className="rounded-tarjeta bg-red-600 px-6 py-6 text-xl font-semibold text-white">
          ✕ No entregado
        </button>
      </div>
    )
  }

  const campoFoto = (
    <div className="space-y-2">
      <label className="block cursor-pointer rounded-xl border-2 border-dashed border-borde bg-superficie p-4 text-center">
        {vista ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={vista} alt="Foto tomada" className="mx-auto max-h-64 rounded-lg object-contain" />
        ) : (
          <span className="text-base font-semibold text-texto">📷 {modo === 'entregado' ? 'Tomar foto de la entrega' : 'Tomar foto (opcional)'}</span>
        )}
        <input name="archivo" type="file" accept="image/*" capture="environment" onChange={elegirFoto} className="sr-only" />
      </label>
      {vista && <p className="text-center text-xs text-texto-suave">Toca la foto para tomar otra</p>}
    </div>
  )

  return (
    <form onSubmit={enviar} className="space-y-4">
      {modo === 'entregado' ? (
        <>
          {campoFoto}
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-texto">¿Quién recibió?</legend>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(parentescos).map(([valor, texto]) => (
                <label
                  key={valor}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-borde bg-superficie p-3 text-sm has-checked:border-green-600 has-checked:bg-green-50"
                >
                  <input
                    type="radio"
                    name="parentesco"
                    value={valor}
                    checked={parentesco === valor}
                    onChange={() => elegirParentesco(valor)}
                    className="h-4 w-4 accent-green-600"
                  />
                  {texto}
                </label>
              ))}
            </div>
          </fieldset>
          <input
            name="recibio"
            value={recibio}
            onChange={(e) => setRecibio(e.target.value)}
            placeholder="Nombre de quien recibió"
            maxLength={80}
            autoComplete="off"
            className="w-full rounded-xl border border-borde bg-white px-4 py-3 text-base text-texto outline-none focus:border-primario"
          />
          <textarea
            name="notaEntrega"
            rows={2}
            maxLength={300}
            placeholder="Notas (opcional). El cliente las verá"
            className="w-full rounded-xl border border-borde bg-white px-4 py-3 text-base text-texto outline-none focus:border-primario"
          />
        </>
      ) : (
        <>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-texto">¿Por qué no se entregó?</legend>
            {Object.entries(motivos).map(([valor, texto]) => (
              <label
                key={valor}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-borde bg-superficie p-4 text-base has-checked:border-red-600 has-checked:bg-red-50"
              >
                <input type="radio" name="motivo" value={valor} checked={motivo === valor} onChange={() => setMotivo(valor)} className="h-5 w-5 accent-red-600" />
                {texto}
              </label>
            ))}
          </fieldset>
          <textarea
            name="nota"
            rows={2}
            maxLength={300}
            placeholder={motivo === 'otro' ? 'Explica qué pasó' : 'Nota (opcional)'}
            className="w-full rounded-xl border border-borde bg-white px-4 py-3 text-base text-texto outline-none focus:border-primario"
          />
          {campoFoto}
        </>
      )}

      {mensaje && (
        <p role="alert" className={`rounded-xl p-3 text-center text-sm font-semibold ${mensaje.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
          {mensaje.texto}
        </p>
      )}

      <button
        type="submit"
        disabled={
          enviando ||
          (modo === 'entregado' && (!foto || !parentesco || recibio.trim().length < 2)) ||
          (modo === 'no_entregado' && !motivo)
        }
        className={`w-full rounded-full px-6 py-4 text-base font-semibold text-white disabled:opacity-50 ${modo === 'entregado' ? 'bg-green-600' : 'bg-red-600'}`}
      >
        {enviando ? 'Guardando…' : modo === 'entregado' ? 'Confirmar entrega' : 'Registrar no entregado'}
      </button>
      <button type="button" onClick={() => { setModo('elegir'); setMensaje(null) }} className="w-full py-2 text-sm text-texto-suave">
        ← Regresar
      </button>
    </form>
  )
}