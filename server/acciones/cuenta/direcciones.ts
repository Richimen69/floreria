'use server'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { direccionesGuardadas } from '@/db/schema'
import { obtenerSesion } from '@/lib/permisos'

export async function eliminarDireccion(id: number) {
  const sesion = await obtenerSesion()
  if (!sesion) return { ok: false, mensaje: 'Inicia sesión' }
  if (!Number.isInteger(id)) return { ok: false, mensaje: 'Dirección no válida' }

  // Solo borra si la dirección es de este cliente
  const borradas = await db
    .delete(direccionesGuardadas)
    .where(and(eq(direccionesGuardadas.id, id), eq(direccionesGuardadas.usuarioId, sesion.user.id)))
    .returning({ id: direccionesGuardadas.id })

  if (borradas.length === 0) return { ok: false, mensaje: 'No encontramos esa dirección' }
  revalidatePath('/cuenta/direcciones')
  return { ok: true, mensaje: 'Dirección eliminada' }
}