// Colores de estado iguales al sistema que ya usa la florería
export const ESTADOS_TRABAJO = {
    pendiente: { texto: 'Pendiente', clase: 'bg-red-600 text-white' },
    proceso: { texto: 'Proceso', clase: 'bg-orange-400 text-white' },
    en_ruta: { texto: 'En ruta', clase: 'bg-neutral-900 text-white' },
    reprogramacion: { texto: 'Reprogramación', clase: 'bg-blue-400 text-white' },
    entregado: { texto: 'Entregado', clase: 'bg-green-600 text-white' },
    cancelado: { texto: 'Cancelado', clase: 'bg-gray-500 text-white line-through' },
} as const

export const ESTADOS_PAGO = {
    pendiente: { texto: 'Pendiente de pago', clase: 'bg-gray-400 text-white' },
    en_revision: { texto: 'Comprobante en revisión', clase: 'bg-sky-600 text-white' },
    pagado: { texto: 'Pagado', clase: 'bg-emerald-600 text-white' },
    rechazado: { texto: 'Pago rechazado', clase: 'bg-red-600 text-white' },
    vencido: { texto: 'Plazo vencido', clase: 'bg-stone-600 text-white' },
    cancelado: { texto: 'Cancelado', clase: 'bg-stone-600 text-white' },
    reembolsado: { texto: 'Reembolsado', clase: 'bg-slate-600 text-white' },
} as const

export const DETALLES_MERCADO_PAGO: Record<string, string> = {
    accredited: 'Acreditado',
    pending_contingency: 'En revisión',
    pending_review_manual: 'En revisión manual',
    cc_rejected_insufficient_amount: 'Fondos insuficientes',
    cc_rejected_bad_filled_security_code: 'Código de seguridad incorrecto',
    cc_rejected_bad_filled_date: 'Fecha de vencimiento incorrecta',
    cc_rejected_bad_filled_other: 'Datos de tarjeta incorrectos',
    cc_rejected_call_for_authorize: 'El banco pide autorizar el pago',
    cc_rejected_high_risk: 'Rechazado por seguridad',
    cc_rejected_other_reason: 'Rechazado por el banco',
    expired: 'Vencido',
}

export const ESTADOS_MERCADO_PAGO: Record<string, string> = {
    approved: 'Aprobado',
    authorized: 'Autorizado',
    pending: 'Pendiente',
    in_process: 'En revisión por Mercado Pago',
    in_mediation: 'En disputa',
    rejected: 'Rechazado',
    cancelled: 'Cancelado',
    refunded: 'Reembolsado',
    charged_back: 'Contracargo',
}

export const METODOS_PAGO: Record<string, string> = {
    transferencia: 'Transferencia',
    mercadopago: 'Mercado Pago',
    whatsapp: 'Acordar por WhatsApp',
}

export type EstadoTrabajo = keyof typeof ESTADOS_TRABAJO
export type EstadoPago = keyof typeof ESTADOS_PAGO

// Pagos que ya no ocupan cupo
export const PAGOS_INACTIVOS: EstadoPago[] = ['rechazado', 'vencido', 'cancelado', 'reembolsado']

// Para wa.me: los celulares de México llevan 52 al inicio
export function whatsappMexico(telefono: string | null, mensaje?: string) {
    if (!telefono) return null
    // México se guarda con 10 dígitos; el extranjero ya trae su lada con "+"
    const digitos = telefono.replace(/\D/g, '')
    const numero = !telefono.startsWith('+') && digitos.length === 10 ? `52${digitos}` : digitos
    return `https://wa.me/${numero}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`
}

type EstadoActual = { estadoPago: EstadoPago; estadoTrabajo: EstadoTrabajo; metodoPago?: string }

// Hacia dónde puede moverse cada estado (cancelar es una acción aparte)
export const FLUJO_TRABAJO: Record<EstadoTrabajo, EstadoTrabajo[]> = {
    pendiente: ['proceso'],
    proceso: ['en_ruta', 'pendiente'],
    en_ruta: ['entregado', 'reprogramacion', 'proceso'],
    reprogramacion: ['proceso', 'en_ruta'], // normalmente regresa a Proceso cuando el cliente elige nueva fecha
    entregado: [],
    cancelado: [],
}

export const FLUJO_PAGO: Record<EstadoPago, EstadoPago[]> = {
    pendiente: ['pagado'],                  // el admin registra un pago recibido por otra vía (o acordado por WhatsApp)
    en_revision: ['pagado', 'rechazado'],   // tras revisar el comprobante
    pagado: ['reembolsado'],
    rechazado: [],
    vencido: [],
    cancelado: [],
    reembolsado: [],
}

const ORDEN_TRABAJO: EstadoTrabajo[] = ['pendiente', 'proceso', 'en_ruta', 'reprogramacion', 'entregado']

export function esRetroceso(de: EstadoTrabajo, a: EstadoTrabajo) {
    return ORDEN_TRABAJO.indexOf(a) < ORDEN_TRABAJO.indexOf(de)
}

// Devuelve null si el cambio es válido, o el motivo por el que no lo es
export function revisarCambio(p: EstadoActual, tipo: 'pago' | 'trabajo', destino: string): string | null {
    if (tipo === 'pago' && destino === 'pagado' && p.metodoPago === 'mercadopago') {
        return 'Los pagos con Mercado Pago se confirman solos'
    }
    if (tipo === 'trabajo') {
        const a = destino as EstadoTrabajo
        if (p.estadoTrabajo === 'cancelado') return 'El pedido está cancelado'
        if (p.estadoTrabajo === 'entregado') return 'El pedido ya fue entregado'
        if (!FLUJO_TRABAJO[p.estadoTrabajo].includes(a)) {
            return `No se puede pasar de “${ESTADOS_TRABAJO[p.estadoTrabajo].texto}” a “${ESTADOS_TRABAJO[a]?.texto ?? a}”`
        }
        if (a !== 'pendiente' && p.estadoPago !== 'pagado') return 'Primero registra el pago del pedido'
        return null
    }

    const a = destino as EstadoPago
    if (!FLUJO_PAGO[p.estadoPago].includes(a)) {
        return `No se puede pasar de “${ESTADOS_PAGO[p.estadoPago].texto}” a “${ESTADOS_PAGO[a]?.texto ?? a}”`
    }
    if (p.estadoTrabajo === 'cancelado' && a !== 'reembolsado') return 'El pedido está cancelado'
    if (a === 'reembolsado' && p.estadoTrabajo !== 'cancelado') return 'Para reembolsar, primero cancela el pedido'
    return null
}

export function revisarCancelacion(p: EstadoActual): string | null {
    if (p.estadoTrabajo === 'entregado') return 'El pedido ya fue entregado'
    if (p.estadoTrabajo === 'cancelado') return 'El pedido ya está cancelado'
    return null
}

export function pendienteDeReembolso(p: EstadoActual) {
    return p.estadoTrabajo === 'cancelado' && p.estadoPago === 'pagado'
}
