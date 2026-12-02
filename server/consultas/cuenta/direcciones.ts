import 'server-only'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/db'
import { colonias, direccionesGuardadas, zonasEnvio } from '@/db/schema'

export async function listarDirecciones(usuarioId: string) {
  const filas = await db
    .select({
      direccion: direccionesGuardadas,
      coloniaNombre: colonias.nombre,
      coloniaTipo: colonias.tipo,
      cp: colonias.cp,
      coloniaLatitud: colonias.latitud,
      coloniaLongitud: colonias.longitud,
      zonaActiva: zonasEnvio.activa,
      costoCentavos: zonasEnvio.costoCentavos,
    })
    .from(direccionesGuardadas)
    .innerJoin(colonias, eq(direccionesGuardadas.coloniaId, colonias.id))
    .leftJoin(zonasEnvio, eq(colonias.zonaId, zonasEnvio.id))
    .where(eq(direccionesGuardadas.usuarioId, usuarioId))
    .orderBy(desc(direccionesGuardadas.usadoEn))

  return filas.map((f) => ({
    ...f.direccion,
    colonia: {
      id: f.direccion.coloniaId,
      nombre: f.coloniaNombre,
      tipo: f.coloniaTipo,
      cp: f.cp,
      latitud: f.coloniaLatitud,
      longitud: f.coloniaLongitud,
      conCobertura: Boolean(f.zonaActiva && f.costoCentavos != null),
      costoCentavos: f.zonaActiva ? f.costoCentavos : null,
    },
  }))
}

export type DireccionConColonia = Awaited<ReturnType<typeof listarDirecciones>>[number]