'use server'

import { and, count, eq, sql } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { after } from 'next/server'
import { db } from '@/db'
import { pedidoEventos, pedidos } from '@/db/schema'
import { fechaLarga } from '@/lib/fechas'
import { ahoraEnAcapulco, diaDeEntrega, pedidoOcupaCupo } from '@/server/calendario'
import { avisarFloreria } from '@/server/notificaciones'

class ErrorCupo extends Error {}

export async function reprogramarPedido(token: string, fecha: string, claveBloque: string): Promise<{ ok: boolean; mensaje: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(token) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, mensaje: 'Datos no válidos' }

  const [p] = await db
    .select({ id: pedidos.id, estado: pedidos.estadoTrabajo, hasta: pedidos.reprogramarHasta })
    .from(pedidos)
    .where(eq(pedidos.token, token))
    .limit(1)
  if (!p || p.estado !== 'reprogramacion' || !p.hasta) return { ok: false, mensaje: 'Este pedido no está pendiente de reprogramar' }

  const ahora = await ahoraEnAcapulco()
  if (fecha < ahora.fecha || fecha > p.hasta) return { ok: false, mensaje: 'Elige una fecha dentro del plazo' }

  // La misma revisión del checkout: horario, excepciones, cierre de la franja y cupo
  const dia = await diaDeEntrega(fecha, ahora.fecha)
  const bloque = dia.bloques.find((b) => b.clave === claveBloque && b.disponible)
  if (!dia.disponible || !bloque) return { ok: false, mensaje: 'Esa franja ya no está disponible; elige otra' }

  try {
    const hecho = await db.transaction(async (tx) => {
      // Último lugar de la franja sin carreras, igual que al crear un pedido
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${fecha}|${bloque.clave}`}))`)

      const [actual] = await tx.select({ estado: pedidos.estadoTrabajo }).from(pedidos).where(eq(pedidos.id, p.id)).for('update')
      if (!actual || actual.estado !== 'reprogramacion') return false

      const [{ ocupados }] = await tx
        .select({ ocupados: count() })
        .from(pedidos)
        .where(and(eq(pedidos.fechaEntrega, fecha), eq(pedidos.bloqueInicio, bloque.inicio), eq(pedidos.bloqueFin, bloque.fin), pedidoOcupaCupo))
      if (ocupados >= bloque.capacidad) throw new ErrorCupo()

      await tx
        .update(pedidos)
        .set({ fechaEntrega: fecha, bloqueInicio: bloque.inicio, bloqueFin: bloque.fin, estadoTrabajo: 'proceso', reprogramarHasta: null })
        .where(eq(pedidos.id, p.id))
      await tx.insert(pedidoEventos).values({
        pedidoId: p.id,
        tipo: 'trabajo',
        de: 'reprogramacion',
        a: 'proceso',
        nota: `Reprogramado por el cliente para el ${fechaLarga(fecha)}, ${bloque.inicio} a ${bloque.fin}`,
      })
      return true
    })

    if (!hecho) return { ok: false, mensaje: 'Este pedido ya se reprogramó' }
  } catch (error) {
    if (error instanceof ErrorCupo) return { ok: false, mensaje: 'Se acaba de llenar esa franja; elige otra' }
    throw error
  }

  updateTag('pedidos')
  after(() => avisarFloreria(p.id, 'Pedido reprogramado por el cliente'))
  return { ok: true, mensaje: '¡Listo! Tu entrega quedó reprogramada' }
}