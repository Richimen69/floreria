// Reglas de las comisiones de vendedores (sin dependencias del servidor: se usan también en el navegador)

export type EstadoComisionVendedor = 'en_proceso' | 'disponible' | 'solicitada' | 'pagada' | 'cancelada'

export const ESTADOS_COMISION: Record<EstadoComisionVendedor, { texto: string; clase: string }> = {
  en_proceso: { texto: 'En proceso', clase: 'bg-fondo text-texto-suave' },
  disponible: { texto: 'Disponible', clase: 'bg-amber-50 text-amber-900' },
  solicitada: { texto: 'Solicitada', clase: 'bg-sky-50 text-sky-900' },
  pagada: { texto: 'Pagada', clase: 'bg-green-50 text-green-800' },
  cancelada: { texto: 'Sin comisión', clase: 'bg-fondo text-texto-suave line-through' },
}

type PedidoComision = {
  estadoPago: string
  estadoTrabajo: string
  comisionPagadaEn: Date | null
  solicitudPagoId: number | null
}

// La comisión se gana cuando el pedido se entrega (y está pagado)
export function estadoComision(p: PedidoComision): EstadoComisionVendedor {
  if (p.comisionPagadaEn) return 'pagada'
  if (p.estadoTrabajo === 'cancelado') return 'cancelada'
  if (p.solicitudPagoId) return 'solicitada'
  if (p.estadoTrabajo === 'entregado' && p.estadoPago === 'pagado') return 'disponible'
  return 'en_proceso'
}

// Día de pago: lo solicitado hasta el 15 se paga el 15; después, el último día del mes
export function proximoDiaDePago(hoy: string) {
  const [anio, mes, dia] = hoy.split('-').map(Number)
  if (dia <= 15) return `${hoy.slice(0, 7)}-15`
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  return `${hoy.slice(0, 7)}-${String(ultimo).padStart(2, '0')}`
}
