'use server'

import { and, count, eq, ne } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import { updateTag } from 'next/cache'
import { z } from 'zod'
import { db } from '@/db'
import { codigosDescuento, pedidos } from '@/db/schema'
import { requireAdmin } from '@/lib/permisos'
import { esquemaCodigo } from '@/lib/validaciones/codigos'
import type { EstadoFormulario } from '@/lib/validaciones/ajustes'

export async function guardarCodigo(id: number | null, _previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await requireAdmin()
  const r = esquemaCodigo.safeParse(Object.fromEntries(formData))
  if (!r.success) return { ok: false, mensaje: 'Revisa los campos marcados', errores: z.flattenError(r.error).fieldErrors }

  // El código no se puede repetir
  const [repetido] = await db
    .select({ id: codigosDescuento.id })
    .from(codigosDescuento)
    .where(id ? and(eq(codigosDescuento.codigo, r.data.codigo), ne(codigosDescuento.id, id)) : eq(codigosDescuento.codigo, r.data.codigo))
    .limit(1)
  if (repetido) return { ok: false, mensaje: 'Ese código ya existe', errores: { codigo: ['Ya existe'] } }

  if (id) await db.update(codigosDescuento).set(r.data).where(eq(codigosDescuento.id, id))
  else await db.insert(codigosDescuento).values(r.data)

  updateTag('codigos')
  redirect('/admin/codigos')
}

export async function eliminarCodigo(id: number) {
  await requireAdmin()
  // Si ya se usó, no se borra (se conserva el historial de comisiones): se desactiva
  const [{ usos }] = await db.select({ usos: count() }).from(pedidos).where(eq(pedidos.codigoId, id))
  if (usos > 0) {
    await db.update(codigosDescuento).set({ activo: false }).where(eq(codigosDescuento.id, id))
  } else {
    await db.delete(codigosDescuento).where(eq(codigosDescuento.id, id))
  }
  updateTag('codigos')
  redirect('/admin/codigos')
}