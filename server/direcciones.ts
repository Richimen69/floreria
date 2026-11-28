import 'server-only'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import type { db } from '@/db'
import { direccionesGuardadas } from '@/db/schema'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const MAXIMO = 10

type Datos = {
  guardarDireccion: boolean
  aliasDireccion: string | null
  direccionId: number | null
  destinatarioNombre: string
  destinatarioTelefono: string
  coloniaId: number
  calle: string
  referencias: string | null
  tipoLugar: string
  nombreLugar: string | null
  detalleLugar: string | null
  relacionLugar: string | null
  entregaLatitud: number | null
  entregaLongitud: number | null
}

export async function guardarDireccionCliente(tx: Tx, usuarioId: string, d: Datos) {
  const ahora = new Date()

  // Usó una dirección guardada pero no quiso actualizarla: solo se marca como usada
  if (!d.guardarDireccion) {
    if (d.direccionId) {
      await tx
        .update(direccionesGuardadas)
        .set({ usadoEn: ahora })
        .where(and(eq(direccionesGuardadas.id, d.direccionId), eq(direccionesGuardadas.usuarioId, usuarioId)))
    }
    return
  }

  const valores = {
    destinatarioNombre: d.destinatarioNombre,
    destinatarioTelefono: d.destinatarioTelefono,
    coloniaId: d.coloniaId,
    calle: d.calle,
    referencias: d.referencias,
    tipoLugar: d.tipoLugar,
    nombreLugar: d.nombreLugar,
    detalleLugar: d.detalleLugar,
    relacionLugar: d.relacionLugar,
    latitud: d.entregaLatitud,
    longitud: d.entregaLongitud,
    usadoEn: ahora,
    ...(d.aliasDireccion ? { alias: d.aliasDireccion } : {}),
  }

  // 1) Actualizar la que eligió (solo si es suya)
  if (d.direccionId) {
    const actualizadas = await tx
      .update(direccionesGuardadas)
      .set(valores)
      .where(and(eq(direccionesGuardadas.id, d.direccionId), eq(direccionesGuardadas.usuarioId, usuarioId)))
      .returning({ id: direccionesGuardadas.id })
    if (actualizadas.length > 0) return
  }

  // 2) Si ya tiene una igual (misma colonia, calle y destinatario), actualizarla en vez de duplicar
  const [igual] = await tx
    .select({ id: direccionesGuardadas.id })
    .from(direccionesGuardadas)
    .where(
      and(
        eq(direccionesGuardadas.usuarioId, usuarioId),
        eq(direccionesGuardadas.coloniaId, d.coloniaId),
        sql`lower(trim(${direccionesGuardadas.calle})) = lower(trim(${d.calle}))`,
        sql`lower(trim(${direccionesGuardadas.destinatarioNombre})) = lower(trim(${d.destinatarioNombre}))`,
      ),
    )
    .limit(1)

  if (igual) {
    await tx.update(direccionesGuardadas).set(valores).where(eq(direccionesGuardadas.id, igual.id))
    return
  }

  // 3) Nueva
  await tx.insert(direccionesGuardadas).values({ usuarioId, ...valores })

  // Máximo 10: se quitan las que llevan más tiempo sin usarse
  const sobrantes = await tx
    .select({ id: direccionesGuardadas.id })
    .from(direccionesGuardadas)
    .where(eq(direccionesGuardadas.usuarioId, usuarioId))
    .orderBy(desc(direccionesGuardadas.usadoEn))
    .offset(MAXIMO)
  if (sobrantes.length > 0) {
    await tx.delete(direccionesGuardadas).where(inArray(direccionesGuardadas.id, sobrantes.map((s) => s.id)))
  }
}