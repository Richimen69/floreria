import 'server-only'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { codigosDescuento } from '@/db/schema'
import { auth } from './auth'

export async function obtenerSesion() {
  // La sesión depende de cada visita: nunca se pre-renderiza
  await connection()
  return auth.api.getSession({ headers: await headers() })
}

export async function requireAdmin() {
  const sesion = await obtenerSesion()
  if (!sesion || sesion.user.role !== 'admin') {
    redirect('/admin/login')
  }
  return sesion
}
// Portal de vendedor: sesión de una cuenta con un código ligado
export async function requireVendedor() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/cuenta/entrar?volver=/vendedor')

  const [codigo] = await db
    .select()
    .from(codigosDescuento)
    .where(eq(codigosDescuento.vendedorId, sesion.user.id))
    .limit(1)
  if (!codigo) redirect('/cuenta/pedidos')

  return { sesion, codigo }
}
