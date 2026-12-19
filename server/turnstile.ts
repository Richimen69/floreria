import 'server-only'
import { headers } from 'next/headers'

// Revisa con Cloudflare que el checkout de invitado lo llenó una persona y no un bot.
// Sin la llave secreta configurada se rechaza (mejor no vender como invitado que dejar pasar bots).
export async function verificarTurnstile(token: string): Promise<boolean> {
  const secreto = process.env.TURNSTILE_SECRET_KEY
  if (!secreto) {
    console.error('Falta TURNSTILE_SECRET_KEY: no se pueden aceptar pedidos de invitado')
    return false
  }
  if (!token || token.length > 2048) return false

  const h = await headers()
  const cuerpo = new URLSearchParams({ secret: secreto, response: token })
  const ip = h.get('cf-connecting-ip')
  if (ip) cuerpo.set('remoteip', ip)

  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: cuerpo,
      signal: AbortSignal.timeout(8000),
    })
    const datos = (await r.json()) as { success?: boolean }
    return datos.success === true
  } catch (error) {
    console.error('Turnstile no respondió:', error)
    return false
  }
}
