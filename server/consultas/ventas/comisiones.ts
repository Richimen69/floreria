import 'server-only'
import { and, asc, gt, gte, lte, ne, eq } from 'drizzle-orm'
import { db } from '@/db'
import { codigosDescuento, pedidos } from '@/db/schema'

export type EstadoComision = 'por_pagar' | 'en_proceso' | 'pagada'

// mes: 'YYYY-MM'. Se agrupa por la fecha de entrega
export async function comisionesDelMes(mes: string) {
  const [anio, numMes] = mes.split('-').map(Number)
  const ultimoDia = new Date(Date.UTC(anio, numMes, 0)).getUTCDate()
  const inicio = `${mes}-01`
  const fin = `${mes}-${String(ultimoDia).padStart(2, '0')}`

  const filas = await db
    .select({
      id: pedidos.id,
      folio: pedidos.folio,
      fechaEntrega: pedidos.fechaEntrega,
      estadoPago: pedidos.estadoPago,
      estadoTrabajo: pedidos.estadoTrabajo,
      ventaCentavos: pedidos.subtotalCentavos,
      descuentoCentavos: pedidos.descuentoCentavos,
      comisionCentavos: pedidos.comisionCentavos,
      comisionPagadaEn: pedidos.comisionPagadaEn,
      codigoId: pedidos.codigoId,
      codigo: pedidos.codigoTexto,
      referenteNombre: codigosDescuento.referenteNombre,
      referenteLugar: codigosDescuento.referenteLugar,
      referenteTelefono: codigosDescuento.referenteTelefono,
    })
    .from(pedidos)
    .leftJoin(codigosDescuento, eq(pedidos.codigoId, codigosDescuento.id))
    .where(
      and(
        gt(pedidos.comisionCentavos, 0),
        gte(pedidos.fechaEntrega, inicio),
        lte(pedidos.fechaEntrega, fin),
        ne(pedidos.estadoTrabajo, 'cancelado'),
      ),
    )
    .orderBy(asc(pedidos.fechaEntrega), asc(pedidos.id))

  // Agrupar por código (cada código es de una persona)
  const grupos = new Map<
    string,
    {
      codigoId: number | null
      codigo: string
      nombre: string
      lugar: string | null
      telefono: string | null
      porPagar: number
      enProceso: number
      pagada: number
      pedidos: (typeof filas[number] & { estado: EstadoComision; ventaNeta: number })[]
    }
  >()

  for (const f of filas) {
    const clave = f.codigo ?? 'SIN-CODIGO'
    if (!grupos.has(clave)) {
      grupos.set(clave, {
        codigoId: f.codigoId,
        codigo: clave,
        nombre: f.referenteNombre ?? 'Sin nombre',
        lugar: f.referenteLugar,
        telefono: f.referenteTelefono,
        porPagar: 0,
        enProceso: 0,
        pagada: 0,
        pedidos: [],
      })
    }
    const g = grupos.get(clave)!
    const estado: EstadoComision = f.comisionPagadaEn
      ? 'pagada'
      : f.estadoPago === 'pagado' && f.estadoTrabajo === 'entregado'
        ? 'por_pagar'
        : 'en_proceso'

    if (estado === 'por_pagar') g.porPagar += f.comisionCentavos
    else if (estado === 'pagada') g.pagada += f.comisionCentavos
    else g.enProceso += f.comisionCentavos

    g.pedidos.push({ ...f, estado, ventaNeta: f.ventaCentavos - f.descuentoCentavos })
  }

  const personas = [...grupos.values()].sort((a, b) => b.porPagar - a.porPagar || a.nombre.localeCompare(b.nombre))
  return {
    inicio,
    fin,
    personas,
    totales: {
      porPagar: personas.reduce((s, p) => s + p.porPagar, 0),
      enProceso: personas.reduce((s, p) => s + p.enProceso, 0),
      pagada: personas.reduce((s, p) => s + p.pagada, 0),
    },
  }
}