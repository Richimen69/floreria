'use server'

import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/db'
import { pedidoEventos, pedidos } from '@/db/schema'
import { ESTADOS_PAGO, ESTADOS_TRABAJO, revisarCambio, revisarCancelacion } from '@/lib/pedidos'
import { requireAdmin } from '@/lib/permisos'
import { ErrorExistencias, descontarExistencias, devolverExistencias } from '@/server/existencias'
import { ErrorPuntos, devolverPuntosDePedido, recobrarPuntosDePedido } from '@/server/puntos'
import {
  notificarAvanceTrabajo,
  notificarCancelacion,
  notificarPagoConfirmado,
  notificarCambioFecha,
  notificarNuevoPlazo,
} from '@/server/notificaciones'
import { and, count, eq, isNotNull, ne, sql } from 'drizzle-orm'
import { pedidoItems } from '@/db/schema'
import { claveBloque } from '@/lib/calendario'
import { fechaLarga, sumarDias } from '@/lib/fechas'
import { ahoraEnAcapulco, diaDeEntrega, pedidoOcupaCupo } from '@/server/calendario'
import { obtenerConfigCalendario } from '@/server/consultas/calendario/calendario'

type Resultado = { ok: boolean; mensaje: string }

export async function cambiarEstado(id: number, tipo: 'pago' | 'trabajo', destino: string): Promise<Resultado> {
  const sesion = await requireAdmin()
  const validos = tipo === 'pago' ? ESTADOS_PAGO : ESTADOS_TRABAJO
  if (!Number.isInteger(id) || !(destino in validos)) return { ok: false, mensaje: 'Estado no válido' }
  if (tipo === 'pago' && destino === 'rechazado') return { ok: false, mensaje: 'Usa “Rechazar comprobante”' }
  if (tipo === 'trabajo' && destino === 'entregado') {
    return { ok: false, mensaje: 'Para marcar como entregado llena los datos de quién recibió' }
  }

  const resultado = await db.transaction(async (tx): Promise<Resultado> => {
    const [p] = await tx
      .select({ estadoPago: pedidos.estadoPago, estadoTrabajo: pedidos.estadoTrabajo, metodoPago: pedidos.metodoPago })
      .from(pedidos)
      .where(eq(pedidos.id, id))
      .for('update')
    if (!p) return { ok: false, mensaje: 'El pedido no existe' }

    const motivo = revisarCambio(p, tipo, destino)
    if (motivo) return { ok: false, mensaje: motivo }

    await tx
      .update(pedidos)
      .set(tipo === 'pago' ? { estadoPago: destino as never } : { estadoTrabajo: destino as never })
      .where(eq(pedidos.id, id))

    await tx.insert(pedidoEventos).values({
      pedidoId: id,
      tipo,
      de: tipo === 'pago' ? p.estadoPago : p.estadoTrabajo,
      a: destino,
      usuarioId: sesion.user.id,
    })

    return { ok: true, mensaje: 'Estado actualizado' }
  })

  if (resultado.ok) {
    updateTag('pedidos')
    if (tipo === 'pago' && destino === 'pagado') after(() => notificarPagoConfirmado(id))
    if (tipo === 'trabajo' && (destino === 'en_ruta' || destino === 'entregado')) {
      after(() => notificarAvanceTrabajo(id, destino))
    }
  }
  return resultado
}

export async function cancelarPedido(id: number, motivo: string): Promise<Resultado> {
  const sesion = await requireAdmin()
  const nota = String(motivo ?? '').trim().slice(0, 300)
  if (!Number.isInteger(id)) return { ok: false, mensaje: 'Pedido no válido' }
  if (nota.length < 3) return { ok: false, mensaje: 'Escribe el motivo de la cancelación' }

  const resultado = await db.transaction(async (tx): Promise<Resultado> => {
    const [p] = await tx
      .select({ estadoPago: pedidos.estadoPago, estadoTrabajo: pedidos.estadoTrabajo })
      .from(pedidos)
      .where(eq(pedidos.id, id))
      .for('update')
    if (!p) return { ok: false, mensaje: 'El pedido no existe' }

    const impedimento = revisarCancelacion(p)
    if (impedimento) return { ok: false, mensaje: impedimento }

    const nuevoPago = p.estadoPago === 'pagado' ? 'pagado' : 'cancelado'

    await tx.update(pedidos).set({ estadoTrabajo: 'cancelado', estadoPago: nuevoPago }).where(eq(pedidos.id, id))
    await tx.insert(pedidoEventos).values({
      pedidoId: id,
      tipo: 'cancelado',
      de: p.estadoTrabajo,
      a: 'cancelado',
      nota,
      usuarioId: sesion.user.id,
    })
    await devolverExistencias(tx, id)
    await devolverPuntosDePedido(tx, id)

    return {
      ok: true,
      mensaje: nuevoPago === 'pagado' ? 'Pedido cancelado. Queda pendiente de reembolso.' : 'Pedido cancelado',
    }
  })

  if (resultado.ok) {
    updateTag('pedidos')
    updateTag('productos')
    after(() => notificarCancelacion(id, 'cancelado', nota)) // ← NUEVO
  }
  return resultado
}

export async function rechazarPago(id: number, motivo: string): Promise<Resultado> {
  const sesion = await requireAdmin()
  const nota = String(motivo ?? '').trim().slice(0, 300)
  if (!Number.isInteger(id)) return { ok: false, mensaje: 'Pedido no válido' }
  if (nota.length < 3) return { ok: false, mensaje: 'Escribe el motivo; el cliente lo verá' }

  const resultado = await db.transaction(async (tx): Promise<Resultado> => {
    const [p] = await tx.select({ estadoPago: pedidos.estadoPago }).from(pedidos).where(eq(pedidos.id, id)).for('update')
    if (!p) return { ok: false, mensaje: 'El pedido no existe' }
    if (p.estadoPago !== 'en_revision') return { ok: false, mensaje: 'Solo se puede rechazar un comprobante en revisión' }

    await tx
      .update(pedidos)
      .set({ estadoPago: 'rechazado', estadoTrabajo: 'cancelado', motivoRechazo: nota })
      .where(eq(pedidos.id, id))
    await tx.insert(pedidoEventos).values({ pedidoId: id, tipo: 'pago', de: 'en_revision', a: 'rechazado', nota, usuarioId: sesion.user.id })
    await devolverExistencias(tx, id)
    await devolverPuntosDePedido(tx, id)
    return { ok: true, mensaje: 'Comprobante rechazado; el pedido se canceló y el horario se liberó' }
  })

  if (resultado.ok) {
    updateTag('pedidos')
    updateTag('productos')
    after(() => notificarCancelacion(id, 'rechazado', nota)) // ← NUEVO
  }
  return resultado
}

export async function resolverPagoMercadoPago(id: number, nota: string): Promise<Resultado> {
  const sesion = await requireAdmin()
  const texto = String(nota ?? '').trim().slice(0, 300)
  if (!Number.isInteger(id)) return { ok: false, mensaje: 'Pedido no válido' }
  if (texto.length < 3) return { ok: false, mensaje: 'Escribe qué se hizo (por ejemplo: “Reembolsado desde Mercado Pago”)' }

  const resultado = await db.transaction(async (tx): Promise<Resultado> => {
    const [p] = await tx.select({ pagoTardio: pedidos.pagoTardio, estadoPago: pedidos.estadoPago }).from(pedidos).where(eq(pedidos.id, id)).for('update')
    if (!p) return { ok: false, mensaje: 'El pedido no existe' }
    if (!p.pagoTardio) return { ok: false, mensaje: 'Este pedido no tiene pagos pendientes de revisar' }

    await tx.update(pedidos).set({ pagoTardio: false }).where(eq(pedidos.id, id))
    await tx.insert(pedidoEventos).values({
      pedidoId: id,
      tipo: 'pago',
      de: p.estadoPago,
      a: p.estadoPago,
      nota: `Revisión de pago resuelta: ${texto}`,
      usuarioId: sesion.user.id,
    })
    return { ok: true, mensaje: 'Marcado como resuelto' }
  })

  if (resultado.ok) updateTag('pedidos')
  return resultado
}

function horaAcapulco() {
  return new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'America/Mexico_City',
  }).format(new Date())
}
// Franjas de una fecha, con su ocupación, para elegir en el panel
export async function franjasParaFecha(fecha: string) {

  await requireAdmin()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false as const, mensaje: 'Fecha no válida' }

  const ahora = await ahoraEnAcapulco()
  if (fecha < ahora.fecha) return { ok: false as const, mensaje: 'Esa fecha ya pasó' }

  const dia = await diaDeEntrega(fecha, ahora.fecha)
  const hora = fecha === ahora.fecha ? horaAcapulco() : null
  return {
    ok: true as const,
    motivo: dia.disponible ? null : dia.motivo,
    franjas: dia.bloques.map((b) => ({
      clave: b.clave,
      inicio: b.inicio,
      fin: b.fin,
      disponible: b.disponible,
      motivo: b.motivo,
      ocupados: b.ocupados,
      capacidad: b.capacidad,
      pasada: hora !== null && b.fin <= hora,
    })),
  }
}

class ErrorFranjaLlena extends Error { }

export async function reprogramarDesdePanel(
  id: number,
  fecha: string,
  claveFranja: string,
  forzar: boolean,
  nota: string,
): Promise<Resultado> {
  const sesion = await requireAdmin()
  if (!Number.isInteger(id) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, mensaje: 'Datos no válidos' }

  const [ahora, config] = await Promise.all([ahoraEnAcapulco(), obtenerConfigCalendario()])
  if (fecha < ahora.fecha) return { ok: false, mensaje: 'Esa fecha ya pasó' }
  if (fecha > sumarDias(ahora.fecha, config.horizonteDias)) return { ok: false, mensaje: 'Esa fecha está fuera del horizonte de reservas' }

  const dia = await diaDeEntrega(fecha, ahora.fecha)
  const franja = dia.bloques.find((b) => b.clave === claveFranja)
  if (!franja) return { ok: false, mensaje: 'Esa franja no existe para esa fecha' }
  if (!forzar && (!dia.disponible || !franja.disponible)) {
    return { ok: false, mensaje: 'Esa franja está llena o cerrada. Marca la casilla si quieres agendarlo de todos modos.' }
  }
  if (fecha === ahora.fecha && franja.fin <= horaAcapulco()) {
    return { ok: false, mensaje: 'Esa franja ya terminó; elige una posterior' }
  }

  const textoNota = String(nota ?? '').trim().slice(0, 200)

  try {
    const resultado = await db.transaction(async (tx): Promise<Resultado> => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${fecha}|${franja.clave}`}))`)

      const [p] = await tx
        .select({ estado: pedidos.estadoTrabajo, fecha: pedidos.fechaEntrega, inicio: pedidos.bloqueInicio, fin: pedidos.bloqueFin })
        .from(pedidos)
        .where(eq(pedidos.id, id))
        .for('update')
      if (!p) return { ok: false, mensaje: 'El pedido no existe' }
      if (p.estado === 'entregado' || p.estado === 'cancelado') return { ok: false, mensaje: 'Este pedido ya no se puede reprogramar' }

      if (!forzar) {
        // El propio pedido no cuenta: si ya estaba en esa franja, no se "ocupa" dos veces
        const [{ ocupados }] = await tx
          .select({ ocupados: count() })
          .from(pedidos)
          .where(and(eq(pedidos.fechaEntrega, fecha), eq(pedidos.bloqueInicio, franja.inicio), eq(pedidos.bloqueFin, franja.fin), ne(pedidos.id, id), pedidoOcupaCupo))
        if (ocupados >= franja.capacidad) throw new ErrorFranjaLlena()
      }

      const nuevoEstado = p.estado === 'reprogramacion' ? 'proceso' : p.estado
      await tx
        .update(pedidos)
        .set({ fechaEntrega: fecha, bloqueInicio: franja.inicio, bloqueFin: franja.fin, estadoTrabajo: nuevoEstado, reprogramarHasta: null })
        .where(eq(pedidos.id, id))

      await tx.insert(pedidoEventos).values({
        pedidoId: id,
        tipo: 'trabajo',
        de: p.estado,
        a: nuevoEstado,
        nota:
          `Fecha cambiada desde el panel: de ${fechaLarga(p.fecha)} ${p.inicio}–${p.fin} a ${fechaLarga(fecha)} ${franja.inicio}–${franja.fin}` +
          (forzar ? ' (fuera de cupo)' : '') +
          (textoNota ? ` · ${textoNota}` : ''),
        usuarioId: sesion.user.id,
      })

      return { ok: true, mensaje: 'Fecha de entrega actualizada' }
    })

    if (resultado.ok) {
      updateTag('pedidos')
      after(() => notificarCambioFecha(id))
    }
    return resultado
  } catch (error) {
    if (error instanceof ErrorFranjaLlena) {
      return { ok: false, mensaje: 'Esa franja se acaba de llenar. Elige otra o marca la casilla para agendarlo de todos modos.' }
    }
    throw error
  }
}
// ───────── Reactivar un pedido que venció o se rechazó ─────────

export type ResultadoReactivar = Resultado & { puedeForzar?: boolean }

class ErrorSinLugar extends Error {}

export async function reactivarPedido(
  id: number,
  modo: 'pagado' | 'plazo',
  horas: number,
  forzar: boolean,
): Promise<ResultadoReactivar> {
  const sesion = await requireAdmin()
  if (!Number.isInteger(id) || (modo !== 'pagado' && modo !== 'plazo')) return { ok: false, mensaje: 'Datos no válidos' }
  if (modo === 'plazo' && (!Number.isInteger(horas) || horas < 1 || horas > 72)) {
    return { ok: false, mensaje: 'El plazo debe ser de 1 a 72 horas' }
  }

  // Datos de la franja del pedido, para revisar el cupo
  const [base] = await db
    .select({ fecha: pedidos.fechaEntrega, inicio: pedidos.bloqueInicio, fin: pedidos.bloqueFin })
    .from(pedidos)
    .where(eq(pedidos.id, id))
    .limit(1)
  if (!base) return { ok: false, mensaje: 'El pedido no existe' }

  const ahora = await ahoraEnAcapulco()
  const franja =
    base.fecha >= ahora.fecha
      ? (await diaDeEntrega(base.fecha, ahora.fecha)).bloques.find((b) => b.inicio === base.inicio && b.fin === base.fin)
      : undefined

  try {
    const resultado = await db.transaction(async (tx): Promise<ResultadoReactivar> => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${base.fecha}|${claveBloque({ inicio: base.inicio, fin: base.fin })}`}))`)

      const [p] = await tx
        .select({
          estadoPago: pedidos.estadoPago,
          estadoTrabajo: pedidos.estadoTrabajo,
          metodoPago: pedidos.metodoPago,
          devueltas: pedidos.existenciasDevueltas,
        })
        .from(pedidos)
        .where(eq(pedidos.id, id))
        .for('update')
      if (!p) return { ok: false, mensaje: 'El pedido no existe' }
      if (p.estadoTrabajo !== 'cancelado' || (p.estadoPago !== 'vencido' && p.estadoPago !== 'rechazado')) {
        return { ok: false, mensaje: 'Solo se reactivan pedidos con plazo vencido o comprobante rechazado' }
      }
      if (p.metodoPago === 'mercadopago') {
        return { ok: false, mensaje: 'Los pedidos de Mercado Pago no se reactivan; pide al cliente que haga uno nuevo' }
      }

      // Cupo: la franja debe existir y tener lugar, salvo que la dueña decida agendarlo de todos modos
      if (!forzar) {
        if (!franja) throw new ErrorSinLugar('Esa franja ya pasó o ya no existe en el calendario.')
        const [{ ocupados }] = await tx
          .select({ ocupados: count() })
          .from(pedidos)
          .where(
            and(
              eq(pedidos.fechaEntrega, base.fecha),
              eq(pedidos.bloqueInicio, base.inicio),
              eq(pedidos.bloqueFin, base.fin),
              ne(pedidos.id, id),
              pedidoOcupaCupo,
            ),
          )
        if (ocupados >= franja.capacidad) throw new ErrorSinLugar(`La franja ya está llena (${ocupados} de ${franja.capacidad}).`)
      }

      // Si al vencer se regresaron las existencias, se vuelven a descontar
      if (p.devueltas) {
        const items = await tx
          .select({ productoId: pedidoItems.productoId, cantidad: pedidoItems.cantidad })
          .from(pedidoItems)
          .where(and(eq(pedidoItems.pedidoId, id), isNotNull(pedidoItems.productoId)))
        await descontarExistencias(
          tx,
          items.map((i) => ({ productoId: i.productoId!, cantidad: i.cantidad })),
        )
      }

      // Si al cancelarse se le regresaron los puntos que usó, se le vuelven a descontar
      await recobrarPuntosDePedido(tx, id)

      const nuevoPago = modo === 'pagado' ? 'pagado' : 'pendiente'
      await tx
        .update(pedidos)
        .set({
          estadoPago: nuevoPago,
          estadoTrabajo: 'pendiente',
          pagoVenceEn: modo === 'plazo' ? new Date(Date.now() + horas * 3_600_000) : null,
          motivoRechazo: null,
          existenciasDevueltas: false,
        })
        .where(eq(pedidos.id, id))

      await tx.insert(pedidoEventos).values({
        pedidoId: id,
        tipo: 'pago',
        de: p.estadoPago,
        a: nuevoPago,
        nota:
          (modo === 'pagado' ? 'Reactivado desde el panel: pago recibido' : `Reactivado desde el panel con ${horas} h para pagar`) +
          (forzar ? ' (fuera de cupo)' : ''),
        usuarioId: sesion.user.id,
      })

      return {
        ok: true,
        mensaje: modo === 'pagado' ? 'Pedido reactivado y pagado' : `Pedido reactivado: el cliente tiene ${horas} h para pagar`,
      }
    })

    if (resultado.ok) {
      updateTag('pedidos')
      updateTag('productos')
      after(() => (modo === 'pagado' ? notificarPagoConfirmado(id) : notificarNuevoPlazo(id)))
    }
    return resultado
  } catch (error) {
    if (error instanceof ErrorSinLugar) {
      return { ok: false, puedeForzar: true, mensaje: `${error.message} ¿Quieres reactivarlo de todos modos?` }
    }
    if (error instanceof ErrorExistencias) {
      return { ok: false, mensaje: `Ya no hay existencias suficientes de “${error.message}”. Ajústalas en el producto y vuelve a intentar.` }
    }
    if (error instanceof ErrorPuntos) {
      return {
        ok: false,
        mensaje: `El cliente ya no tiene los puntos que había usado en este pedido (${error.message.toLowerCase()}). Dale puntos desde su ficha en Clientes o pídele que haga un pedido nuevo.`,
      }
    }
    throw error
  }
}
