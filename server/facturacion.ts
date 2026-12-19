import 'server-only'
import { randomUUID } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/db'
import { datosFiscales } from '@/db/schema'
import { subirArchivoPrivadoR2 } from '@/lib/r2'
import { esquemaFactura, type DatosFactura } from '@/lib/validaciones/facturacion'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
const MAXIMO = 4 * 1024 * 1024 // 4 MB

export type FacturaLista = DatosFactura & { constanciaKey: string | null }

type Resultado =
  | { ok: true; factura: FacturaLista | null }
  | { ok: false; mensaje: string; errores: Record<string, string[] | undefined> }

export async function prepararFactura(
  formData: FormData,
  ajustes: { facturacionActiva: boolean; constanciaObligatoria: boolean },
  usuarioId: string | null, // null = invitado
): Promise<Resultado> {
  if (!ajustes.facturacionActiva || formData.get('requiereFactura') !== 'on') return { ok: true, factura: null }

  const r = esquemaFactura.safeParse(Object.fromEntries(formData))
  if (!r.success) {
    return { ok: false, mensaje: 'Revisa los datos de facturación', errores: z.flattenError(r.error).fieldErrors }
  }
  const d = r.data
  let constanciaKey: string | null = null

  const archivo = formData.get('constancia')
  if (archivo instanceof File && archivo.size > 0) {
    if (archivo.size > MAXIMO) return { ok: false, mensaje: 'La constancia no debe pesar más de 4 MB', errores: { constancia: ['Muy pesada'] } }
    const buffer = Buffer.from(await archivo.arrayBuffer())
    // Se revisa el contenido, no solo el nombre: un PDF real empieza con "%PDF"
    if (buffer.subarray(0, 4).toString() !== '%PDF') {
      return { ok: false, mensaje: 'La constancia debe ser un archivo PDF', errores: { constancia: ['Debe ser PDF'] } }
    }
    constanciaKey = `constancias/${usuarioId ?? 'invitados'}/${randomUUID()}.pdf`
    await subirArchivoPrivadoR2(constanciaKey, buffer, 'application/pdf')
  } else if (d.datosFiscalesId && usuarioId) {
    // Reutilizar la constancia guardada, solo si esos datos son de este cliente y del mismo RFC
    const [guardados] = await db
      .select({ constanciaKey: datosFiscales.constanciaKey })
      .from(datosFiscales)
      .where(and(eq(datosFiscales.id, d.datosFiscalesId), eq(datosFiscales.usuarioId, usuarioId), eq(datosFiscales.rfc, d.rfc)))
      .limit(1)
    constanciaKey = guardados?.constanciaKey ?? null
  }

  if (ajustes.constanciaObligatoria && !constanciaKey) {
    return { ok: false, mensaje: 'Sube tu constancia de situación fiscal', errores: { constancia: ['Obligatoria'] } }
  }

  return { ok: true, factura: { ...d, constanciaKey } }
}

// Guarda (o actualiza) los datos fiscales del cliente para la próxima compra
export async function guardarDatosFiscales(tx: Tx, usuarioId: string, f: FacturaLista) {
  await tx
    .insert(datosFiscales)
    .values({
      usuarioId,
      rfc: f.rfc,
      razonSocial: f.razonSocial,
      cp: f.cpFiscal,
      regimen: f.regimen,
      uso: f.usoCfdi,
      correo: f.correoFactura,
      constanciaKey: f.constanciaKey,
      usadoEn: new Date(),
    })
    .onConflictDoUpdate({
      target: [datosFiscales.usuarioId, datosFiscales.rfc],
      set: {
        razonSocial: f.razonSocial,
        cp: f.cpFiscal,
        regimen: f.regimen,
        uso: f.usoCfdi,
        correo: f.correoFactura,
        // Si esta vez no subió constancia, se conserva la anterior
        constanciaKey: sql`coalesce(excluded.constancia_key, ${datosFiscales.constanciaKey})`,
        usadoEn: new Date(),
      },
    })
}