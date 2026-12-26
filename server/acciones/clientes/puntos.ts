'use server'

import { and, eq, ne } from 'drizzle-orm'
import { db } from '@/db'
import { user } from '@/db/schema'
import { requireAdmin } from '@/lib/permisos'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { ErrorPuntos, abonarPuntos, quitarPuntos } from '@/server/puntos'

// La florería da o quita puntos a un cliente (por ejemplo, para compensarlo o corregir un error)
export async function ajustarPuntosCliente(usuarioId: string, formData: FormData): Promise<{ ok: boolean; mensaje: string }> {
  const sesion = await requireAdmin()

  const puntos = Math.trunc(Number(formData.get('puntos')))
  const nota = String(formData.get('nota') ?? '').trim().slice(0, 200)
  if (!Number.isFinite(puntos) || puntos === 0 || Math.abs(puntos) > 100000) {
    return { ok: false, mensaje: 'Escribe los puntos: positivo para dar, negativo para quitar' }
  }
  if (nota.length < 3) return { ok: false, mensaje: 'Escribe el motivo; el cliente lo verá en su historial' }

  const [cliente] = await db.select({ id: user.id }).from(user).where(and(eq(user.id, usuarioId), ne(user.role, 'admin'))).limit(1)
  if (!cliente) return { ok: false, mensaje: 'El cliente no existe' }

  const { puntosVigenciaMeses } = await obtenerAjustes()
  try {
    await db.transaction(async (tx) => {
      if (puntos > 0) {
        await abonarPuntos(tx, { usuarioId, puntos, tipo: 'ajuste', vigenciaMeses: puntosVigenciaMeses, nota, creadoPor: sesion.user.id })
      } else {
        await quitarPuntos(tx, { usuarioId, puntos: -puntos, nota, creadoPor: sesion.user.id })
      }
    })
  } catch (error) {
    if (error instanceof ErrorPuntos) return { ok: false, mensaje: `No se pueden quitar tantos puntos: ${error.message.toLowerCase()}` }
    throw error
  }

  return { ok: true, mensaje: puntos > 0 ? `Se agregaron ${puntos} puntos` : `Se quitaron ${-puntos} puntos` }
}
