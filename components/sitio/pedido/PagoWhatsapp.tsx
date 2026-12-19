'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { formatearPrecio } from '@/lib/utils'
import { subirComprobante } from '@/server/acciones/pedidos/comprobantes'
import { AvisoPlazo } from './AvisoPlazo'

const dos = (n: number) => String(n).padStart(2, '0')

type Props = {
  token: string
  folio: string
  totalCentavos: number
  venceEn: string
  enlace: string // wa.me con el mensaje ya escrito
  porCierre: boolean
  horario: string
  bloque: string
}

export function PagoWhatsapp({ token, folio, totalCentavos, venceEn, enlace, porCierre, horario, bloque }: Props) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [subiendo, iniciar] = useTransition()

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    setError(null)
    iniciar(async () => {
      const r = await subirComprobante(token, datos)
      if (r.ok) router.refresh()
      else setError(r.mensaje)
    })
  }
  const [ahora, setAhora] = useState<number | null>(null) // null en el servidor y en el primer render

  // La hora solo se lee en el navegador, después de hidratar
  useEffect(() => {
    const tic = () => setAhora(Date.now())
    const primero = setTimeout(tic, 0)
    const intervalo = setInterval(tic, 1000)
    return () => {
      clearTimeout(primero)
      clearInterval(intervalo)
    }
  }, [])

  const restante = ahora === null ? null : Date.parse(venceEn) - ahora
  const vencido = restante !== null && restante <= 0

  // Al vencer, se recarga la página para mostrar que el plazo terminó
  useEffect(() => {
    if (vencido) router.refresh()
  }, [vencido, router])

  const total = restante === null ? null : Math.max(0, Math.floor(restante / 1000))
  const tiempo =
    total === null ? '–:––:––' : `${Math.floor(total / 3600)}:${dos(Math.floor((total % 3600) / 60))}:${dos(total % 60)}`
  // Con plazos largos el límite puede caer otro día: se muestra la fecha completa
  const horaLimite = new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Mexico_City',
  }).format(new Date(venceEn))
  const urgente = restante !== null && restante < 15 * 60_000

  return (
    <section className="space-y-4 rounded-tarjeta border-2 border-primario/30 bg-superficie p-5">
      <div className={`rounded-xl p-3 text-center ${urgente ? 'bg-red-50 text-red-800' : 'bg-primario-suave text-primario-oscuro'}`}>
        <p className="font-mono text-3xl font-semibold tabular-nums">{tiempo}</p>
        <p className="text-sm">para acordar y realizar tu pago (hasta el {horaLimite})</p>
      </div>
      <AvisoPlazo porCierre={porCierre} horario={horario} bloque={bloque} restante={restante} />

      <div className="space-y-2">
        <h2 className="font-titulos text-lg font-semibold text-texto">Acordemos tu pago por WhatsApp</h2>
        <p className="text-sm text-texto-suave">
          Escríbenos y te decimos cómo pagar. En cuanto recibamos tu pago, confirmamos tu pedido y te avisamos por correo.
        </p>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-fondo px-4 py-3 text-sm">
          <span className="text-texto-suave">Pedido <span className="font-mono font-semibold text-texto">{folio}</span></span>
          <span className="font-semibold text-texto">{formatearPrecio(totalCentavos)}</span>
        </div>
      </div>

      <a
        href={enlace}
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-full items-center justify-center rounded-full bg-[#25d366] px-6 py-3 text-sm font-semibold text-white hover:opacity-90"
      >
        Escribir por WhatsApp
      </a>
      <form onSubmit={enviar} className="space-y-3 border-t border-borde pt-4">
        <label htmlFor="comprobante" className="block text-sm font-medium text-texto">
          ¿Ya pagaste? Sube tu comprobante <span className="font-normal text-texto-suave">(opcional)</span>
        </label>
        <input
          id="comprobante"
          name="comprobante"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          required
          className="block w-full text-sm text-texto-suave file:mr-3 file:rounded-full file:border-0 file:bg-primario-suave file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primario-oscuro"
        />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={subiendo}
          className="w-full rounded-full border border-borde px-6 py-3 text-sm font-semibold text-texto hover:border-primario disabled:opacity-60"
        >
          {subiendo ? 'Subiendo…' : 'Enviar comprobante'}
        </button>
      </form>

    </section>
  )
}
