'use server'

import { and, count, eq, inArray, sql } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/db'
import { colonias, pedidoEventos, pedidoItems, pedidos, productos, user, zonasEnvio } from '@/db/schema'
import { instanteAcapulco, restarMinutos } from '@/lib/fechas'
import { crearPreferencia, mercadoPagoDisponible } from '@/lib/mercadopago'
import { obtenerSesion } from '@/lib/permisos'
import { leerJson } from '@/lib/validaciones/calendario'
import { MENSAJE_CODIGO_INVITADO, esquemaInvitado, telefono, validarCheckout } from '@/lib/validaciones/checkout'
import { cotizarCarrito } from '@/server/acciones/catalogo/carrito'
import { ahoraEnAcapulco, pedidoOcupaCupo } from '@/server/calendario'
import { evaluarCodigo } from '@/server/codigos'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { legalesPublicadas } from '@/server/consultas/sitio/legales'
import { guardarDireccionCliente } from '@/server/direcciones'
import { ErrorExistencias, descontarExistencias } from '@/server/existencias'
import { notificarPedidoCreado } from '@/server/notificaciones'
import { vencerPedidosExpirados } from '@/server/vencimientos'
import { guardarDatosFiscales, prepararFactura } from '@/server/facturacion'
import { codigoDeVendedor } from '@/server/consultas/ventas/vendedor'
import { verificarTurnstile } from '@/server/turnstile'
import { maximoUsable, puntosPorGanar, reglasDe } from '@/lib/puntos'
import { ErrorPuntos, saldoEnTx, usarPuntos } from '@/server/puntos'
import { z } from 'zod'

export type ResultadoPedido =
  | { ok: true; token: string; urlPago?: string; paraCliente?: boolean }
  | { ok: false; mensaje: string; errores?: Record<string, string[] | undefined>; volverAlCarrito?: boolean; requiereCuenta?: boolean }

class ErrorCupoLleno extends Error { }
class ErrorCodigo extends Error { }

// Datos del cliente cuando un vendedor captura el pedido por él (por ejemplo, un huésped)
const esquemaCliente = z.object({
  clienteNombre: z.string().trim().min(2, 'Escribe el nombre de tu cliente').max(80),
  clienteTelefono: telefono('Escribe un celular válido de tu cliente'),
  clienteEmail: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || z.email().safeParse(v).success, 'Correo no válido')
    .transform((v) => (v ? v.toLowerCase() : null)),
})

export async function crearPedido(formData: FormData): Promise<ResultadoPedido> {
  const sesion = await obtenerSesion()
  if (!sesion && formData.get('paraCliente') === 'on') {
    return { ok: false, mensaje: 'Inicia sesión con tu cuenta de vendedor.', requiereCuenta: true }
  }

  const [ajustes, ahora] = await Promise.all([obtenerAjustes(), ahoraEnAcapulco()])

  const validacion = validarCheckout(Object.fromEntries(formData))
  if (!validacion.ok) return { ok: false, mensaje: 'Revisa los campos marcados', errores: validacion.errores }
  const datos = validacion.datos

  // Compra como invitado: nombre y correo, sin códigos, y Cloudflare confirma que no es un bot
  let invitado: { nombre: string; email: string } | null = null
  if (!sesion) {
    const r = esquemaInvitado.safeParse(Object.fromEntries(formData))
    if (!r.success) return { ok: false, mensaje: 'Revisa tus datos', errores: z.flattenError(r.error).fieldErrors }
    if (datos.codigo) return { ok: false, mensaje: MENSAJE_CODIGO_INVITADO, errores: { codigo: [MENSAJE_CODIGO_INVITADO] } }
    if (!(await verificarTurnstile(String(formData.get('cf-turnstile-response') ?? '')))) {
      const texto = 'No pudimos confirmar que no eres un robot. Vuelve a marcar la casilla e intenta de nuevo.'
      return { ok: false, mensaje: texto, errores: { turnstile: [texto] } }
    }
    invitado = { nombre: r.data.compradorNombre, email: r.data.compradorEmail }
  }
  const usuarioId = sesion?.user.id ?? null

  // Puntos que el cliente quiere usar (solo con cuenta, para sí mismo y con el cashback activo)
  const puntosPedidos = Math.max(0, Math.floor(Number(formData.get('puntosUsar') ?? 0)) || 0)

  // Pedido de un vendedor para su cliente: va a nombre del cliente y siempre con el código del vendedor
  let cliente: { nombre: string; telefono: string; email: string | null } | null = null
  if (sesion && formData.get('paraCliente') === 'on') {
    const codigoVendedor = await codigoDeVendedor(sesion.user.id)
    if (!codigoVendedor) return { ok: false, mensaje: 'Solo los vendedores pueden hacer pedidos para un cliente.' }
    const r = esquemaCliente.safeParse(Object.fromEntries(formData))
    if (!r.success) return { ok: false, mensaje: 'Revisa los datos de tu cliente', errores: z.flattenError(r.error).fieldErrors }
    cliente = { nombre: r.data.clienteNombre, telefono: r.data.clienteTelefono, email: r.data.clienteEmail }
    datos.codigo = codigoVendedor.codigo
  }

  const reglas = reglasDe(ajustes)
  // Los pedidos de un vendedor para su cliente y los de invitados no usan ni generan puntos
  const conPuntos = Boolean(sesion) && !cliente && reglas.activo
  if (puntosPedidos > 0 && !conPuntos) {
    return { ok: false, mensaje: 'En este pedido no se pueden usar puntos.', errores: { puntosUsar: ['No disponible'] } }
  }

  const metodoActivo =
    datos.metodoPago === 'mercadopago'
      ? ajustes.mercadoPagoActivo && mercadoPagoDisponible()
      : datos.metodoPago === 'whatsapp'
        ? ajustes.whatsappPagoActivo && Boolean(ajustes.whatsapp)
        : ajustes.transferenciaActiva
  if (!metodoActivo) {
    return { ok: false, mensaje: 'Ese método de pago no está disponible. Elige otro.', errores: { metodoPago: ['No disponible'] } }
  }

  const legales = await legalesPublicadas()
  if (legales.length > 0 && !datos.aceptaLegales) {
    return { ok: false, mensaje: 'Para continuar, acepta los términos.', errores: { aceptaLegales: ['Obligatorio'] } }
  }
  const version = (slug: string) => legales.find((l) => l.slug === slug)?.version ?? null

  // Quién compra: el cliente del vendedor, el invitado o el dueño de la cuenta
  // (sin correo del cliente, los avisos le llegan al vendedor para que se los pase)
  const comprador = cliente
    ? { nombre: cliente.nombre, telefono: cliente.telefono, email: cliente.email ?? sesion!.user.email }
    : invitado
      ? { nombre: invitado.nombre, telefono: datos.compradorTelefono, email: invitado.email }
      : { nombre: sesion!.user.name, telefono: datos.compradorTelefono, email: sesion!.user.email }

  await vencerPedidosExpirados()

  let cotizacion
  try {
    cotizacion = await cotizarCarrito(leerJson(formData.get('carrito')))
  } catch {
    return { ok: false, mensaje: 'Tu carrito no es válido. Revísalo de nuevo.', volverAlCarrito: true }
  }

  if (!cotizacion.listo || !cotizacion.dia || !cotizacion.bloqueElegido) {
    return {
      ok: false,
      mensaje: 'Algo cambió en tu carrito (precio, disponibilidad u horario). Revísalo antes de continuar.',
      volverAlCarrito: true,
    }
  }

  const [colonia] = await db
    .select({ nombre: colonias.nombre, cp: colonias.cp, zona: zonasEnvio.nombre, costo: zonasEnvio.costoCentavos, activa: zonasEnvio.activa })
    .from(colonias)
    .leftJoin(zonasEnvio, eq(colonias.zonaId, zonasEnvio.id))
    .where(eq(colonias.id, datos.coloniaId))
    .limit(1)

  if (!colonia || !colonia.activa || colonia.costo == null || !colonia.zona) {
    return { ok: false, mensaje: 'Por el momento no tenemos entregas en esa colonia.', errores: { coloniaId: ['Sin cobertura'] } }
  }

  const fecha = cotizacion.dia.fecha
  const bloque = cotizacion.bloqueElegido
  const subtotal = cotizacion.total
  const envio = colonia.costo

  const cierreBloque = Date.parse(instanteAcapulco(fecha, restarMinutos(bloque.inicio, bloque.minutosCierre)))
  // WhatsApp tiene su propio plazo (en horas); transferencia y Mercado Pago usan el de minutos
  const plazoMinutos = datos.metodoPago === 'whatsapp' ? ajustes.plazoWhatsappHoras * 60 : ajustes.plazoPagoMinutos
  const pagoVenceEn = new Date(Math.min(Date.now() + plazoMinutos * 60_000, cierreBloque))
  const preparada = await prepararFactura(formData, ajustes, usuarioId)
  if (!preparada.ok) return { ok: false, mensaje: preparada.mensaje, errores: preparada.errores }
  const factura = preparada.factura

  // Ficha técnica de cada producto: se copia al pedido y nunca viaja al navegador
  const idsProductos = [...new Set(cotizacion.lineas.map((l) => l.productoId))]
  const fichas = new Map(
    (
      await db
        .select({ id: productos.id, ficha: productos.fichaTecnica })
        .from(productos)
        .where(inArray(productos.id, idsProductos))
    ).map((f) => [f.id, f.ficha]),
  )

  try {
    const { id, token, folio, descontoExistencias, totalPedido } = await db.transaction(async (tx) => {
      // Último lugar del bloque sin carreras
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${fecha}|${bloque.clave}`}))`)

      const [{ ocupados }] = await tx
        .select({ ocupados: count() })
        .from(pedidos)
        .where(and(eq(pedidos.fechaEntrega, fecha), eq(pedidos.bloqueInicio, bloque.inicio), eq(pedidos.bloqueFin, bloque.fin), pedidoOcupaCupo))
      if (ocupados >= bloque.capacidad) throw new ErrorCupoLleno()

      // El código se valida otra vez aquí, con candado, para que dos compras a la vez no rebasen los usos
      let codigoAplicado: { id: number; texto: string; descuentoCentavos: number; comisionCentavos: number } | null = null
      if (datos.codigo) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`codigo|${datos.codigo}`}))`)
        const r = await evaluarCodigo(tx, {
          texto: datos.codigo,
          subtotalCentavos: subtotal,
          hoy: ahora.fecha,
          hayTemporada: Boolean(cotizacion.temporada),
          usuarioId,
        })
        if (!r.ok) throw new ErrorCodigo(r.mensaje)
        codigoAplicado = r
      }
      const descuento = codigoAplicado?.descuentoCentavos ?? 0
      // Puntos: se revisa el saldo aquí, con candado, para que dos compras no gasten los mismos
      let puntosUsados = 0
      if (puntosPedidos > 0 && usuarioId) {
        const saldo = await saldoEnTx(tx, usuarioId)
        const maximo = maximoUsable(reglas, saldo, subtotal - descuento + envio)
        if (puntosPedidos > maximo) {
          throw new ErrorPuntos(maximo > 0 ? `Puedes usar hasta ${maximo} puntos en este pedido.` : 'Por ahora no puedes usar puntos en este pedido.')
        }
        puntosUsados = puntosPedidos
      }
      const totalPedido = subtotal - descuento + envio - puntosUsados * 100

      const descontoExistencias = await descontarExistencias(
        tx,
        cotizacion.lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })),
      )

      const [pedido] = await tx
        .insert(pedidos)
        .values({
          usuarioId,
          compradorNombre: comprador.nombre,
          compradorTelefono: comprador.telefono,
          compradorEmail: comprador.email,
          creadoPorVendedor: Boolean(cliente),
          tipoEntrega: 'envio',
          fechaEntrega: fecha,
          bloqueInicio: bloque.inicio,
          bloqueFin: bloque.fin,
          destinatarioNombre: datos.destinatarioNombre,
          destinatarioTelefono: datos.destinatarioTelefono,
          coloniaId: datos.coloniaId,
          coloniaNombre: colonia.nombre,
          cp: colonia.cp,
          zonaNombre: colonia.zona,
          calle: datos.calle,
          referencias: datos.referencias,
          entregaLatitud: datos.entregaLatitud,
          entregaLongitud: datos.entregaLongitud,
          tipoLugar: datos.tipoLugar,
          nombreLugar: datos.nombreLugar,
          detalleLugar: datos.detalleLugar,
          relacionLugar: datos.relacionLugar,
          paraTarjeta: datos.paraTarjeta,
          mensajeTarjeta: datos.mensajeTarjeta,
          firmaTarjeta: datos.firmaTarjeta,
          anonimo: datos.anonimo,
          tarjetaEnBlanco: datos.tarjetaEnBlanco,
          notas: datos.notas,
          subtotalCentavos: subtotal,
          envioCentavos: envio,
          descuentoCentavos: descuento,
          totalCentavos: totalPedido,
          codigoId: codigoAplicado?.id ?? null,
          codigoTexto: codigoAplicado?.texto ?? null,
          comisionCentavos: codigoAplicado?.comisionCentavos ?? 0,
          puntosUsados,
          puntosPorGanar: conPuntos ? puntosPorGanar(reglas, subtotal, descuento, puntosUsados) : 0,
          metodoPago: datos.metodoPago,
          pagoVenceEn,
          versionPrivacidad: version('aviso-de-privacidad'),
          versionTerminos: version('terminos'),
          versionCancelaciones: version('cancelaciones'),
          legalesAceptadosEn: legales.length > 0 ? new Date() : null,
          requiereFactura: Boolean(factura),
          facturaRfc: factura?.rfc ?? null,
          facturaRazonSocial: factura?.razonSocial ?? null,
          facturaCp: factura?.cpFiscal ?? null,
          facturaRegimen: factura?.regimen ?? null,
          facturaUso: factura?.usoCfdi ?? null,
          facturaCorreo: factura?.correoFactura ?? null,
          facturaConstanciaKey: factura?.constanciaKey ?? null,
          facturaEstado: factura ? 'pendiente' : null,
        })
        .returning({ id: pedidos.id, token: pedidos.token, folio: pedidos.folio })

      await tx.insert(pedidoItems).values(
        cotizacion.lineas.map((l) => ({
          pedidoId: pedido.id,
          productoId: l.productoId,
          nombre: l.nombre ?? 'Producto',
          imagen: l.imagen,
          diseno: l.diseno,
          disenoNombre: l.disenoNombre,
          cantidad: l.cantidad,
          precioUnitarioCentavos: l.precioUnitario,
          subtotalCentavos: l.subtotal,
          enOferta: l.enOferta,
          deTemporada: l.deTemporada,
          fichaTecnica: fichas.get(l.productoId) ?? null,
        })),
      )

      await tx.insert(pedidoEventos).values({ pedidoId: pedido.id, tipo: 'creado', a: 'nuevo', usuarioId, nota: invitado ? 'Compra como invitado' : null })
      if (puntosUsados > 0 && usuarioId) await usarPuntos(tx, usuarioId, puntosUsados, pedido.id, `Pedido ${pedido.folio}`)
      // El invitado no tiene cuenta: no se guarda nada para la próxima compra.
      // El celular y los datos fiscales del cliente no se guardan en la cuenta del vendedor
      if (sesion) {
        if (!cliente) await tx.update(user).set({ telefono: datos.compradorTelefono }).where(eq(user.id, sesion.user.id))
        await guardarDireccionCliente(tx, sesion.user.id, datos)
        if (factura && !cliente) await guardarDatosFiscales(tx, sesion.user.id, factura)
      }

      return { id: pedido.id, token: pedido.token, folio: pedido.folio, descontoExistencias, totalPedido } // ← CORREGIDO: se regresa el total
    })

    updateTag('pedidos')
    if (descontoExistencias) updateTag('productos')
    after(() => notificarPedidoCreado(id))

    // Con Mercado Pago, se crea el enlace de pago y el cliente va directo a pagar
    if (datos.metodoPago === 'mercadopago') {
      try {
        const { preferenciaId, urlPago } = await crearPreferencia({
          pedidoId: id,
          folio,
          token,
          totalCentavos: totalPedido, // ← CORREGIDO: el total con descuento
          venceEn: pagoVenceEn,
          compradorEmail: comprador.email,
          compradorNombre: comprador.nombre,
        })
        await db.update(pedidos).set({ mpPreferenciaId: preferenciaId }).where(eq(pedidos.id, id))
        // El vendedor no paga: recibe el enlace del pedido para mandárselo a su cliente
        if (cliente) return { ok: true, token, paraCliente: true }
        return { ok: true, token, urlPago }
      } catch (error) {
        // El pedido ya existe; el cliente podrá reintentar desde la página de su pedido
        console.error('No se pudo crear la preferencia de Mercado Pago:', error)
      }
    }

    return { ok: true, token, ...(cliente ? { paraCliente: true } : {}) }
  } catch (error) {
    if (error instanceof ErrorCupoLleno) {
      return {
        ok: false,
        mensaje: 'Se acaba de llenar el horario que elegiste. Por favor elige otra franja o fecha.',
        errores: { fecha: ['Horario lleno'] },
      }
    }
    if (error instanceof ErrorExistencias) {
      return { ok: false, mensaje: `Ya no hay existencias suficientes de “${error.message}”.`, volverAlCarrito: true }
    }
    // ← CORREGIDO: el código dejó de ser válido entre que se aplicó y se confirmó
    if (error instanceof ErrorPuntos) {
      return { ok: false, mensaje: error.message, errores: { puntosUsar: [error.message] } }
    }
    if (error instanceof ErrorCodigo) {
      return { ok: false, mensaje: `No pudimos aplicar el código: ${error.message}`, errores: { codigo: [error.message] } }
    }
    throw error
  }
}