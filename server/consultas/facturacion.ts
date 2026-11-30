import 'server-only'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/db'
import { datosFiscales } from '@/db/schema'

export async function listarDatosFiscales(usuarioId: string) {
  const filas = await db
    .select()
    .from(datosFiscales)
    .where(eq(datosFiscales.usuarioId, usuarioId))
    .orderBy(desc(datosFiscales.usadoEn))

  // Al navegador solo se manda si hay constancia, no dónde está guardada
  return filas.map(({ constanciaKey, ...resto }) => ({ ...resto, tieneConstancia: Boolean(constanciaKey) }))
}

export type DatosFiscalesCliente = Awaited<ReturnType<typeof listarDatosFiscales>>[number]