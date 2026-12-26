import 'server-only'
import { asc, eq, and, count } from 'drizzle-orm'
import { db } from '@/db'
import { codigosDescuento, pedidoItems, pedidos, pedidoEventos, solicitudesPago, user } from '@/db/schema'
import { enviarCorreo } from '@/lib/correo'
import {
  avisoFloreria,
  comprobanteRecibido,
  pagoConfirmado,
  pedidoCancelado,
  pedidoRecibido,
  pedidoEnCamino,
  pedidoEntregado,
  pedidoRecibidoMercadoPago,
  pedidoRecibidoWhatsapp,
  facturaEmitida,
  pedidoNoEntregado,
  cambioFechaEntrega,
  solicitudPagoComision,
  pagoComisionRealizado,
  type Marca,
  type PedidoCorreo,
} from '@/lib/correos/plantillas'
import { fechaLarga } from '@/lib/fechas'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { MOTIVOS_NO_ENTREGA, PARENTESCOS_ENTREGA } from '@/lib/entregas'
import { enlaceWhatsapp } from '@/lib/whatsapp'
import { formatearPrecio } from '@/lib/utils'



const SITIO = process.env.SITIO_URL ?? 'http://localhost:3000'
const ADMIN = process.env.ADMIN_URL ?? `${SITIO}/admin`

async function cargar(id: number) {
  const [[p], items, a] = await Promise.all([
    db.select().from(pedidos).where(eq(pedidos.id, id)).limit(1),
    db.select({ nombre: pedidoItems.nombre, cantidad: pedidoItems.cantidad, disenoNombre: pedidoItems.disenoNombre }).from(pedidoItems).where(eq(pedidoItems.pedidoId, id)).orderBy(asc(pedidoItems.id)),
    obtenerAjustes(),
  ])
  if (!p) return null

  const marca: Marca = { nombre: a.nombre, logoUrl: a.logoUrl, color: a.colorPrimario, sitioUrl: SITIO }
  const pedido: PedidoCorreo = {
    folio: p.folio,
    token: p.token,
    compradorNombre: p.compradorNombre,
    totalCentavos: p.totalCentavos,
    fechaTexto: fechaLarga(p.fechaEntrega),
    bloque: `${p.bloqueInicio} a ${p.bloqueFin}`,
    destinatarioNombre: p.destinatarioNombre,
    direccion: [p.calle, p.coloniaNombre].filter(Boolean).join(', '),
    productos: items,
    descuentoCentavos: p.descuentoCentavos,
    codigo: p.codigoTexto,
    puntosUsados: p.puntosUsados,
  }
  return { p, a, marca, pedido }
}

// Correo al cliente con las instrucciones para pagar según el método elegido
async function enviarInstruccionesPago(d: NonNullable<Awaited<ReturnType<typeof cargar>>>) {
  const { p, a, marca, pedido } = d

  const horaLimite = p.pagoVenceEn
    ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' }).format(p.pagoVenceEn)
    : ''

  if (p.compradorEmail) {
    if (p.metodoPago === 'mercadopago') {
      await enviarCorreo({ para: p.compradorEmail, responderA: a.email, ...pedidoRecibidoMercadoPago(marca, pedido, horaLimite) })
    } else if (p.metodoPago === 'whatsapp') {
      const urlWhatsapp = enlaceWhatsapp(
        a.whatsapp,
        `Hola, quiero acordar el pago de mi pedido ${p.folio} por ${formatearPrecio(p.totalCentavos)}.`,
      )
      await enviarCorreo({ para: p.compradorEmail, responderA: a.email, ...pedidoRecibidoWhatsapp(marca, pedido, horaLimite, urlWhatsapp) })
    } else if (a.clabe) {
      await enviarCorreo({
        para: p.compradorEmail,
        responderA: a.email,
        ...pedidoRecibido(marca, pedido, { banco: a.banco ?? '', titular: a.titularCuenta ?? '', clabe: a.clabe, horaLimite }),
      })
    }
  }
}

export async function notificarPedidoCreado(id: number) {
  const d = await cargar(id)
  if (!d) return
  const { p, a, marca, pedido } = d

  await enviarInstruccionesPago(d)
  if (a.correoAvisos) {
    const titulo = p.metodoPago === 'whatsapp' ? 'Nuevo pedido · acordar pago por WhatsApp' : 'Nuevo pedido'
    await enviarCorreo({ para: a.correoAvisos, ...avisoFloreria(marca, titulo, pedido, `${ADMIN}/pedidos/${id}`) })
  }
}

// Pedido reactivado con un plazo nuevo: se le reenvían al cliente las instrucciones de pago
export async function notificarNuevoPlazo(id: number) {
  const d = await cargar(id)
  if (!d) return
  await enviarInstruccionesPago(d)
}

export async function notificarComprobanteSubido(id: number) {
  const d = await cargar(id)
  if (!d) return
  const { p, a, marca, pedido } = d

  if (p.compradorEmail) await enviarCorreo({ para: p.compradorEmail, responderA: a.email, ...comprobanteRecibido(marca, pedido) })
  if (a.correoAvisos) {
    await enviarCorreo({ para: a.correoAvisos, ...avisoFloreria(marca, 'Comprobante por revisar', pedido, `${ADMIN}/pedidos/${id}`) })
  }
}

export async function notificarPagoConfirmado(id: number) {
  const d = await cargar(id)
  if (!d?.p.compradorEmail) return
  await enviarCorreo({ para: d.p.compradorEmail, responderA: d.a.email, ...pagoConfirmado(d.marca, d.pedido) })
}

export async function notificarCancelacion(id: number, motivo: 'rechazado' | 'vencido' | 'cancelado', detalle: string | null = null) {
  const d = await cargar(id)
  if (!d?.p.compradorEmail) return
  await enviarCorreo({
    para: d.p.compradorEmail,
    responderA: d.a.email,
    ...pedidoCancelado(d.marca, d.pedido, motivo, detalle ?? d.p.motivoRechazo),
  })
}

async function primeraVezEn(id: number, estado: string) {
  const [{ veces }] = await db
    .select({ veces: count() })
    .from(pedidoEventos)
    .where(and(eq(pedidoEventos.pedidoId, id), eq(pedidoEventos.tipo, 'trabajo'), eq(pedidoEventos.a, estado)))
  return veces === 1
}

export async function notificarAvanceTrabajo(id: number, estado: 'en_ruta' | 'entregado') {
  if (!(await primeraVezEn(id, estado))) return

  const d = await cargar(id)
  if (!d?.p.compradorEmail) return

  const correo =
    estado === 'en_ruta'
      ? pedidoEnCamino(d.marca, d.pedido)
      : pedidoEntregado(d.marca, d.pedido, {
        recibio: d.p.entregaRecibio,
        parentesco: d.p.entregaParentesco ? (PARENTESCOS_ENTREGA[d.p.entregaParentesco] ?? d.p.entregaParentesco) : null,
        nota: d.p.entregaNota,
        fechaHora: d.p.entregadoEn
          ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Mexico_City' }).format(d.p.entregadoEn)
          : null,
        puntosGanados: d.p.puntosAcreditadosEn ? d.p.puntosPorGanar : 0,
      })
  await enviarCorreo({ para: d.p.compradorEmail, responderA: d.a.email, ...correo })
}

export async function avisarFloreria(id: number, titulo: string) {
  const d = await cargar(id)
  if (!d?.a.correoAvisos) return
  await enviarCorreo({ para: d.a.correoAvisos, ...avisoFloreria(d.marca, titulo, d.pedido, `${ADMIN}/pedidos/${id}`) })
}
export async function notificarFacturaEmitida(id: number) {
  const d = await cargar(id)
  const destino = d?.p.facturaCorreo ?? d?.p.compradorEmail
  if (!d || !destino) return
  await enviarCorreo({ para: destino, responderA: d.a.email, ...facturaEmitida(d.marca, d.pedido) })
}

export async function notificarNoEntregado(id: number) {
  const d = await cargar(id)
  if (!d) return
  const motivo = MOTIVOS_NO_ENTREGA[d.p.noEntregaMotivo ?? ''] ?? 'no especificado'
  const hasta = d.p.reprogramarHasta ? fechaLarga(d.p.reprogramarHasta) : 'los próximos días'

  if (d.p.compradorEmail) {
    await enviarCorreo({ para: d.p.compradorEmail, responderA: d.a.email, ...pedidoNoEntregado(d.marca, d.pedido, motivo, hasta) })
  }
  await avisarFloreria(id, `No entregado: ${motivo}`)
}

export async function notificarCambioFecha(id: number) {
  const d = await cargar(id)
  if (!d?.p.compradorEmail) return
  await enviarCorreo({ para: d.p.compradorEmail, responderA: d.a.email, ...cambioFechaEntrega(d.marca, d.pedido) })
}
// A la florería: un vendedor pidió el pago de sus comisiones
export async function notificarSolicitudPago(solicitudId: number) {
  const [[s], a] = await Promise.all([
    db
      .select({
        monto: solicitudesPago.montoCentavos,
        fechaPago: solicitudesPago.fechaPago,
        codigo: codigosDescuento.codigo,
        referente: codigosDescuento.referenteNombre,
        vendedor: user.name,
        pedidos: count(pedidos.id),
      })
      .from(solicitudesPago)
      .innerJoin(codigosDescuento, eq(solicitudesPago.codigoId, codigosDescuento.id))
      .leftJoin(user, eq(solicitudesPago.vendedorId, user.id))
      .leftJoin(pedidos, eq(pedidos.solicitudPagoId, solicitudesPago.id))
      .where(eq(solicitudesPago.id, solicitudId))
      .groupBy(solicitudesPago.id, codigosDescuento.id, user.id),
    obtenerAjustes(),
  ])
  if (!s || !a.correoAvisos) return

  const marca: Marca = { nombre: a.nombre, logoUrl: a.logoUrl, color: a.colorPrimario, sitioUrl: SITIO }
  await enviarCorreo({
    para: a.correoAvisos,
    ...solicitudPagoComision(
      marca,
      {
        vendedor: s.referente ?? s.vendedor ?? 'Vendedor',
        codigo: s.codigo,
        montoCentavos: s.monto,
        pedidos: s.pedidos,
        fechaPagoTexto: fechaLarga(s.fechaPago),
      },
      `${ADMIN}/comisiones`,
    ),
  })
}

// Al vendedor: la florería registró el pago de su solicitud
export async function notificarPagoComision(solicitudId: number) {
  const [[s], a] = await Promise.all([
    db
      .select({
        monto: solicitudesPago.montoCentavos,
        nota: solicitudesPago.nota,
        codigo: codigosDescuento.codigo,
        nombre: user.name,
        email: user.email,
      })
      .from(solicitudesPago)
      .innerJoin(codigosDescuento, eq(solicitudesPago.codigoId, codigosDescuento.id))
      .innerJoin(user, eq(solicitudesPago.vendedorId, user.id))
      .where(eq(solicitudesPago.id, solicitudId))
      .limit(1),
    obtenerAjustes(),
  ])
  if (!s) return

  const marca: Marca = { nombre: a.nombre, logoUrl: a.logoUrl, color: a.colorPrimario, sitioUrl: SITIO }
  await enviarCorreo({
    para: s.email,
    responderA: a.email,
    ...pagoComisionRealizado(marca, { nombre: s.nombre, codigo: s.codigo, montoCentavos: s.monto, nota: s.nota }),
  })
}
