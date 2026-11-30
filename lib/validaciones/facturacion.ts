import { z } from 'zod'
import { REGIMENES_FISCALES, USOS_CFDI, normalizarRfc, validarRfc } from '@/lib/facturacion'

export const esquemaFactura = z
  .object({
    rfc: z.string().transform(normalizarRfc),
    razonSocial: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, 'Escribe el nombre o razón social como aparece en tu constancia')
      .max(254),
    cpFiscal: z.string().trim().regex(/^\d{5}$/, 'El código postal fiscal tiene 5 dígitos'),
    regimen: z.string().refine((v) => v in REGIMENES_FISCALES, 'Elige tu régimen fiscal'),
    usoCfdi: z.string().refine((v) => v in USOS_CFDI, 'Elige el uso del CFDI'),
    correoFactura: z.email('Escribe un correo válido'),
    datosFiscalesId: z
      .string()
      .optional()
      .transform((v) => (v && /^\d+$/.test(v) ? Number(v) : null)),
  })
  .superRefine((d, ctx) => {
    const error = validarRfc(d.rfc)
    if (error) ctx.addIssue({ code: 'custom', path: ['rfc'], message: error })
  })

export type DatosFactura = z.infer<typeof esquemaFactura>