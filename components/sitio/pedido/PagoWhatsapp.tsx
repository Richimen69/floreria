'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { formatearPrecio } from '@/lib/utils'

const dos = (n: number) => String(n).padStart(2, '0')

type Props = {
  folio: string
  totalCentavos: number
  venceEn: string
  enlace: string // wa.me con el mensaje ya escrito
}

export function PagoWhatsapp({ folio, totalCentavos, venceEn, enlace }: Props) {
  const router = useRouter()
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
  const horaLimite = new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Mexico_City',
  }).format(new Date(venceEn))
  const urgente = restante !== null && restante < 15 * 60_000

  return (
    <section className="space-y-4 rounded-tarjeta border-2 border-primario/30 bg-superficie p-5">
      <div className={`rounded-xl p-3 text-center ${urgente ? 'bg-red-50 text-red-800' : 'bg-primario-suave text-primario-oscuro'}`}>
        <p className="font-mono text-3xl font-semibold tabular-nums">{tiempo}</p>
        <p className="text-sm">para acordar y realizar tu pago (hasta las {horaLimite})</p>
      </div>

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
      <p className="text-center text-xs text-texto-suave">
        Si no se acuerda el pago antes de las {horaLimite}, el pedido se cancela y el horario se libera.
      </p>
    </section>
  )
}