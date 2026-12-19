'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { formatearPrecio } from '@/lib/utils'
import { adjuntarComprobanteSolicitud, deshacerPagoSolicitud, marcarSolicitudPagada } from '@/server/acciones/ventas/comisiones'

type Props = { id: number; nombre: string; montoCentavos: number; pagada: boolean; tieneComprobante: boolean }

const ACEPTA = 'image/jpeg,image/png,image/webp,application/pdf'

export function AccionesSolicitud({ id, nombre, montoCentavos, pagada, tieneComprobante }: Props) {
  const router = useRouter()
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [guardando, iniciar] = useTransition()

  function pagar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    iniciar(async () => {
      const r = await marcarSolicitudPagada(id, datos)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) {
        setAbierto(false)
        router.refresh()
      }
    })
  }

  function adjuntar(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const datos = new FormData()
    datos.set('comprobante', archivo)
    iniciar(async () => {
      const r = await adjuntarComprobanteSolicitud(id, datos)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) router.refresh()
    })
  }

  function deshacer() {
    if (!confirm(`¿Deshacer el pago de ${formatearPrecio(montoCentavos)} a ${nombre}? La solicitud vuelve a pendiente.`)) return
    iniciar(async () => {
      const r = await deshacerPagoSolicitud(id)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) router.refresh()
    })
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {pagada ? (
        <div className="flex items-center gap-3">
          <label className={`cursor-pointer text-xs font-medium text-primario hover:underline ${guardando ? 'pointer-events-none opacity-50' : ''}`}>
            {guardando ? 'Subiendo…' : tieneComprobante ? 'Reemplazar comprobante' : 'Adjuntar comprobante'}
            <input type="file" accept={ACEPTA} onChange={adjuntar} className="sr-only" />
          </label>
          <button type="button" onClick={deshacer} disabled={guardando} className="text-xs text-texto-suave hover:text-red-700 hover:underline disabled:opacity-50">
            Deshacer
          </button>
        </div>
      ) : abierto ? (
        <form onSubmit={pagar} className="w-72 max-w-full space-y-2 rounded-xl border border-borde bg-fondo p-3 text-left">
          <p className="text-xs font-semibold text-texto">
            Pago de {formatearPrecio(montoCentavos)} a {nombre}
          </p>
          <input type="hidden" name="montoCentavos" value={montoCentavos} />
          <input
            name="nota"
            maxLength={200}
            placeholder="Cómo se pagó (opcional): Transferencia BBVA"
            className="w-full rounded-lg border border-borde bg-white px-3 py-2 text-xs text-texto outline-none focus:border-primario"
          />
          <label className="block space-y-1">
            <span className="text-xs text-texto-suave">Comprobante (opcional, lo puedes adjuntar después)</span>
            <input name="comprobante" type="file" accept={ACEPTA} className="block w-full text-xs text-texto file:mr-2 file:rounded-full file:border-0 file:bg-primario-suave file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-texto" />
          </label>
          <p className="text-[11px] text-texto-suave">El vendedor verá la nota y el comprobante en su portal.</p>
          <div className="flex gap-2">
            <button type="submit" disabled={guardando} className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-50">
              {guardando ? 'Guardando…' : 'Confirmar pago'}
            </button>
            <button type="button" disabled={guardando} onClick={() => setAbierto(false)} className="px-2 text-xs text-texto-suave hover:text-texto">
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setMensaje(null)
            setAbierto(true)
          }}
          className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro"
        >
          Marcar pagada
        </button>
      )}
      {mensaje && <p className={`text-xs ${mensaje.ok ? 'text-green-700' : 'text-red-700'}`}>{mensaje.texto}</p>}
    </div>
  )
}
