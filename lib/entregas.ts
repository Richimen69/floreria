import 'server-only'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export const MOTIVOS_NO_ENTREGA: Record<string, string> = {
  nadie: 'No había nadie para recibir',
  no_contesta: 'No contesta el teléfono',
  direccion: 'Dirección incorrecta o no encontrada',
  sin_acceso: 'Lugar cerrado o sin acceso',
  rechazo: 'El destinatario rechazó el pedido',
  otro: 'Otro motivo',
}

// Quién recibió el pedido respecto al destinatario
export const PARENTESCOS_ENTREGA: Record<string, string> = {
  destinatario: 'El destinatario',
  familiar: 'Familiar',
  pareja: 'Pareja',
  amigo: 'Amigo(a)',
  vecino: 'Vecino(a)',
  companero: 'Compañero(a) de trabajo',
  recepcion: 'Recepción o caseta',
  otro: 'Otro',
}

export const DIAS_PARA_REPROGRAMAR = 2

// El PIN se guarda como "sal:hash"; comparar es lento a propósito (scrypt) para dificultar adivinarlo
export function cifrarPin(pin: string) {
  const sal = randomBytes(16).toString('hex')
  const hash = scryptSync(pin, sal, 32).toString('hex')
  return `${sal}:${hash}`
}

export function pinCorrecto(pin: string, guardado: string | null) {
  if (!guardado) return false
  const [sal, hash] = guardado.split(':')
  if (!sal || !hash) return false
  const calculado = scryptSync(pin, sal, 32)
  const esperado = Buffer.from(hash, 'hex')
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado)
}