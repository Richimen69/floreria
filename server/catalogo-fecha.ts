import 'server-only'
import { diasEntre } from '@/lib/fechas'
import { calcularPrecio } from '@/lib/precios'
import { ahoraEnAcapulco, diaDeEntrega, siguientesFechasDisponibles } from '@/server/calendario'
import { temporadaParaFecha } from '@/server/consultas/calendario/temporadas'

// ¿Se puede entregar algo ese día?
export async function evaluarFechaCatalogo(fecha: string) {
  const ahora = await ahoraEnAcapulco()
  if (fecha < ahora.fecha) {
    return { fecha, hoy: ahora.fecha, disponible: false, motivo: 'Esa fecha ya pasó', proximas: await siguientesFechasDisponibles(4, ahora.fecha), temporada: null }
  }

  const [dia, temporada] = await Promise.all([diaDeEntrega(fecha, ahora.fecha), temporadaParaFecha(fecha)])
  return {
    fecha,
    hoy: ahora.fecha,
    disponible: dia.disponible,
    motivo: dia.disponible ? null : dia.motivo,
    proximas: dia.disponible ? [] : await siguientesFechasDisponibles(4, ahora.fecha),
    temporada,
  }
}

type ProductoCatalogo = Parameters<typeof calcularPrecio>[0] & {
  diasAnticipacion: number
  sePuedePedir: boolean
  precioActualCentavos: number
  enOferta: boolean
}

// Deja solo lo que se puede entregar esa fecha, con el precio de esa fecha
export function productosParaFecha<T extends ProductoCatalogo>(
  productos: T[],
  e: { fecha: string; hoy: string; temporada: Awaited<ReturnType<typeof temporadaParaFecha>> },
): T[] {
  const diasDisponibles = diasEntre(e.hoy, e.fecha)
  return productos
    .filter((p) => p.sePuedePedir && p.diasAnticipacion <= diasDisponibles)
    .map((p) => {
      const { precioCentavos, enOferta } = calcularPrecio(p, e.fecha, e.hoy, e.temporada)
      return { ...p, precioActualCentavos: precioCentavos, enOferta }
    })
}