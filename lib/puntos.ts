// Reglas del cashback (sin dependencias del servidor: se usan también en el checkout). 1 punto = $1.

export type ReglasPuntos = {
  activo: boolean
  porcentaje: number // % que se gana
  usoMaxPorcentaje: number // % del pedido que se puede pagar con puntos
  minimo: number // saldo mínimo para poder usarlos
  vigenciaMeses: number
}

export function reglasDe(a: {
  cashbackActivo: boolean
  cashbackPorcentaje: number
  puntosUsoMaxPorcentaje: number
  puntosMinimo: number
  puntosVigenciaMeses: number
}): ReglasPuntos {
  return {
    activo: a.cashbackActivo,
    porcentaje: a.cashbackPorcentaje,
    usoMaxPorcentaje: a.puntosUsoMaxPorcentaje,
    minimo: a.puntosMinimo,
    vigenciaMeses: a.puntosVigenciaMeses,
  }
}

export const TIPOS_MOVIMIENTO: Record<string, string> = {
  ganado: 'Ganados por tu pedido',
  usado: 'Usados en tu pedido',
  devuelto: 'Devueltos por pedido cancelado',
  vencido: 'Vencidos',
  ajuste: 'Ajuste de la florería',
}

// Puntos que gana un pedido: % de lo pagado por los productos (sin envío, sin código ni puntos), hacia abajo
export function puntosPorGanar(r: ReglasPuntos, subtotalCentavos: number, descuentoCentavos: number, puntosUsados: number) {
  if (!r.activo) return 0
  const baseCentavos = Math.max(0, subtotalCentavos - descuentoCentavos - puntosUsados * 100)
  return Math.floor((baseCentavos * r.porcentaje) / 100 / 100)
}

// Máximo de puntos que se pueden usar en un pedido (0 si no llega al mínimo)
export function maximoUsable(r: ReglasPuntos, saldo: number, totalCentavos: number) {
  if (!r.activo || saldo <= 0 || saldo < r.minimo) return 0
  const tope = Math.floor((totalCentavos * r.usoMaxPorcentaje) / 100 / 100)
  return Math.max(0, Math.min(saldo, tope))
}

// Suma meses a una fecha 'YYYY-MM-DD' (si el día no existe, queda en el último del mes)
export function sumarMeses(fecha: string, meses: number) {
  const [a, m, d] = fecha.split('-').map(Number)
  const total = a * 12 + (m - 1) + meses
  const anio = Math.floor(total / 12)
  const mes = (total % 12) + 1
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  return `${anio}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`
}
