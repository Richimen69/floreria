'use server'

import { eq } from 'drizzle-orm'
import { updateTag } from 'next/cache'
import { z } from 'zod'
import { db } from '@/db'
import { ajustesSitio } from '@/db/schema'
import { cifrarPin } from '@/lib/entregas'
import { requireAdmin } from '@/lib/permisos'
import { esquemaAjustes, type EstadoFormulario } from '@/lib/validaciones/ajustes'

export async function guardarAjustes(
  _estadoPrevio: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  await requireAdmin()

  const resultado = esquemaAjustes.safeParse(Object.fromEntries(formData))
  if (!resultado.success) {
    return {
      ok: false,
      mensaje: 'Revisa los campos marcados',
      errores: z.flattenError(resultado.error).fieldErrors,
    }
  }

  // El PIN no se guarda tal cual: se cifra, y si viene vacío se conserva el anterior
  const { pinRepartidores, ...datos } = resultado.data

  await db
    .update(ajustesSitio)
    .set({
      ...datos,
      ...(pinRepartidores ? { pinRepartidoresHash: cifrarPin(pinRepartidores) } : {}),
    })
    .where(eq(ajustesSitio.id, 1))

  updateTag('ajustes')
  return { ok: true, mensaje: 'Cambios guardados' }
}