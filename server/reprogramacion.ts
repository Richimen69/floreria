import 'server-only'
import { sumarDias } from '@/lib/fechas'
import { ahoraEnAcapulco, diaDeEntrega } from '@/server/calendario'

export type OpcionFecha = {
  fecha: string
  disponible: boolean
  motivo: string | null
  bloques: { clave: string; inicio: string; fin: string; disponible: boolean; motivo: string | null }[]
}

// Fechas que el cliente puede elegir: desde hoy hasta el límite de reprogramación
export async function opcionesReprogramacion(hasta: string): Promise<{ hoy: string; vencido: boolean; fechas: OpcionFecha[] }> {
  const ahora = await ahoraEnAcapulco()
  if (hasta < ahora.fecha) return { hoy: ahora.fecha, vencido: true, fechas: [] }

  const fechas: string[] = []
  for (let f = ahora.fecha; f <= hasta; f = sumarDias(f, 1)) fechas.push(f)

  // La fecha mínima es hoy: no se aplica la anticipación del producto
  const dias = await Promise.all(fechas.map((f) => diaDeEntrega(f, ahora.fecha)))
  return {
    hoy: ahora.fecha,
    vencido: false,
    fechas: dias.map((d) => ({
      fecha: d.fecha,
      disponible: d.disponible,
      motivo: d.disponible ? null : d.motivo,
      bloques: d.bloques.map((b) => ({ clave: b.clave, inicio: b.inicio, fin: b.fin, disponible: b.disponible, motivo: b.motivo })),
    })),
  }
}