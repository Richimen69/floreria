import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

export const COOKIE_REPARTIDOR = 'repartidor'
export const DURACION_SESION_MS = 12 * 60 * 60 * 1000

function firmar(expira: number, pinHash: string) {
  return createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(`${expira}.${pinHash}`).digest('hex')
}

export function crearSesionRepartidor(pinHash: string) {
  const expira = Date.now() + DURACION_SESION_MS
  return `${expira}.${firmar(expira, pinHash)}`
}

export function sesionRepartidorValida(valor: string | undefined, pinHash: string | null) {
  if (!valor || !pinHash) return false
  const [textoExpira, firma] = valor.split('.')
  const expira = Number(textoExpira)
  if (!expira || !firma || expira < Date.now()) return false
  const a = Buffer.from(firma)
  const b = Buffer.from(firmar(expira, pinHash))
  return a.length === b.length && timingSafeEqual(a, b)
}