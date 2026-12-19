'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'

type ApiTurnstile = {
  render: (el: HTMLElement, opciones: Record<string, unknown>) => string
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: ApiTurnstile
  }
}

// Casilla "no soy robot" de Cloudflare. Deja el campo oculto cf-turnstile-response dentro del formulario.
// Cada respuesta sirve una sola vez: al cambiar `reinicio` se dibuja de nuevo.
export function Turnstile({ siteKey, reinicio, error }: { siteKey: string; reinicio: number; error?: string }) {
  const caja = useRef<HTMLDivElement>(null)
  const [listo, setListo] = useState(false)

  // Si el script ya se había cargado antes (por ejemplo, al regresar de paso), se usa de inmediato
  useEffect(() => {
    if (window.turnstile) setListo(true)
  }, [])

  useEffect(() => {
    if (!listo || !caja.current || !window.turnstile) return
    const id = window.turnstile.render(caja.current, { sitekey: siteKey, language: 'es', theme: 'light' })
    return () => window.turnstile?.remove(id)
  }, [listo, siteKey, reinicio])

  return (
    <div className="space-y-1.5">
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setListo(true)} />
      <div ref={caja} className="min-h-16" />
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  )
}
