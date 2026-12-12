'use server'

import { and, count, eq, ne } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import { updateTag } from 'next/cache'
import { z } from 'zod'
import { db } from '@/db'
import { codigosDescuento, pedidos, user } from '@/db/schema'
import { requireAdmin } from '@/lib/permisos'
import { esquemaCodigo } from '@/lib/validaciones/codigos'
import type { EstadoFormulario } from '@/lib/validaciones/ajustes'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Una cuenta es "vendedor" mientras tenga un código ligado; si lo pierde, vuelve a ser cliente
async function quitarRolVendedor(tx: Tx, usuarioId: string) {
  await tx
    .update(user)
    .set({ role: 'cliente' })
    .where(and(eq(user.id, usuarioId), eq(user.role, 'vendedor')))
}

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

  // Vendedor: el correo de una cuenta ya registrada en el sitio (opcional)
  const correo = String(formData.get('vendedorCorreo') ?? '').trim().toLowerCase()
  let vendedorId: string | null = null
  if (correo) {
    const [cuenta] = await db.select({ id: user.id, role: user.role }).from(user).where(eq(user.email, correo)).limit(1)
    if (!cuenta) {
      return {
        ok: false,
        mensaje: 'Revisa los campos marcados',
        errores: { vendedorCorreo: ['No hay ninguna cuenta con ese correo. Pídele al vendedor que se registre primero en el sitio'] },
      }
    }
    if (cuenta.role === 'admin') {
      return { ok: false, mensaje: 'Revisa los campos marcados', errores: { vendedorCorreo: ['Esa cuenta es de administrador'] } }
    }
    const [otro] = await db
      .select({ codigo: codigosDescuento.codigo })
      .from(codigosDescuento)
      .where(id ? and(eq(codigosDescuento.vendedorId, cuenta.id), ne(codigosDescuento.id, id)) : eq(codigosDescuento.vendedorId, cuenta.id))
      .limit(1)
    if (otro) {
      return { ok: false, mensaje: 'Revisa los campos marcados', errores: { vendedorCorreo: [`Esa cuenta ya está ligada al código ${otro.codigo}`] } }
    }
    vendedorId = cuenta.id
  }

  await db.transaction(async (tx) => {
    // Si el código cambia de vendedor (o se le quita), el anterior vuelve a ser cliente
    if (id) {
      const [actual] = await tx.select({ vendedorId: codigosDescuento.vendedorId }).from(codigosDescuento).where(eq(codigosDescuento.id, id)).limit(1)
      if (actual?.vendedorId && actual.vendedorId !== vendedorId) await quitarRolVendedor(tx, actual.vendedorId)
      await tx.update(codigosDescuento).set({ ...r.data, vendedorId }).where(eq(codigosDescuento.id, id))
    } else {
      await tx.insert(codigosDescuento).values({ ...r.data, vendedorId })
    }
    if (vendedorId) {
      await tx.update(user).set({ role: 'vendedor' }).where(and(eq(user.id, vendedorId), eq(user.role, 'cliente')))
    }
  })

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
    await db.transaction(async (tx) => {
      const [c] = await tx.select({ vendedorId: codigosDescuento.vendedorId }).from(codigosDescuento).where(eq(codigosDescuento.id, id)).limit(1)
      if (c?.vendedorId) await quitarRolVendedor(tx, c.vendedorId)
      await tx.delete(codigosDescuento).where(eq(codigosDescuento.id, id))
    })
  }
  updateTag('codigos')
  redirect('/admin/codigos')
}
