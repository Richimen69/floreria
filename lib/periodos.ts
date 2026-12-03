import { sumarDias } from '@/lib/fechas'

export type Rango = { inicio: string; fin: string }
export type Periodo = { actual: Rango; anterior: Rango; etiqueta: string; comparacion: string }

export const PERIODOS = [
  { clave: 'hoy', texto: 'Hoy' },
  { clave: '7d', texto: 'Últimos 7 días' },
  { clave: 'mes', texto: 'Este mes' },
  { clave: 'mes-anterior', texto: 'Mes anterior' },
] as const

const ultimoDia = (mes: string) => {
  const [a, m] = mes.split('-').map(Number)
  return new Date(Date.UTC(a, m, 0)).getUTCDate()
}
const mesAnterior = (mes: string) => {
  const [a, m] = mes.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}
const mesCompleto = (mes: string): Rango => ({ inicio: `${mes}-01`, fin: `${mes}-${String(ultimoDia(mes)).padStart(2, '0')}` })

const nombreMes = (mes: string) =>
  new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mes}-15T12:00:00Z`))

// Calcula el periodo elegido y el anterior del mismo tamaño, para comparar
export function calcularPeriodo(clave: string | undefined, mesElegido: string | undefined, hoy: string): Periodo {
  if (mesElegido && /^\d{4}-\d{2}$/.test(mesElegido)) {
    return { actual: mesCompleto(mesElegido), anterior: mesCompleto(mesAnterior(mesElegido)), etiqueta: nombreMes(mesElegido), comparacion: 'vs mes anterior' }
  }

  switch (clave) {
    case '7d':
      return {
        actual: { inicio: sumarDias(hoy, -6), fin: hoy },
        anterior: { inicio: sumarDias(hoy, -13), fin: sumarDias(hoy, -7) },
        etiqueta: 'Últimos 7 días',
        comparacion: 'vs 7 días previos',
      }
    case 'mes': {
      const mes = hoy.slice(0, 7)
      const dia = Number(hoy.slice(8, 10))
      const previo = mesAnterior(mes)
      const diaPrevio = Math.min(dia, ultimoDia(previo))
      return {
        actual: { inicio: `${mes}-01`, fin: hoy },
        // Mismos días del mes anterior, para comparar parejo
        anterior: { inicio: `${previo}-01`, fin: `${previo}-${String(diaPrevio).padStart(2, '0')}` },
        etiqueta: 'Este mes',
        comparacion: 'vs mismo periodo del mes anterior',
      }
    }
    case 'mes-anterior': {
      const previo = mesAnterior(hoy.slice(0, 7))
      return { actual: mesCompleto(previo), anterior: mesCompleto(mesAnterior(previo)), etiqueta: nombreMes(previo), comparacion: 'vs mes previo' }
    }
    default:
      return { actual: { inicio: hoy, fin: hoy }, anterior: { inicio: sumarDias(hoy, -1), fin: sumarDias(hoy, -1) }, etiqueta: 'Hoy', comparacion: 'vs ayer' }
  }
}