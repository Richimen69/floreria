import { z } from 'zod'

const checkbox = z.string().optional().transform((v) => v === 'on')
const textoOpcional = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : null))
const fechaOpcional = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Fecha no válida')
  .transform((v) => (v ? v : null))
const enteroOpcional = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || /^\d+$/.test(v), 'Escribe un número entero')
  .transform((v) => (v ? Number(v) : null))
const pesosOpcionales = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || /^\d+(\.\d{1,2})?$/.test(v), 'Escribe una cantidad válida, ej. 100 o 99.50')
  .transform((v) => (v ? Math.round(Number(v) * 100) : null))

export const esquemaCodigo = z
  .object({
    codigo: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{3,30}$/, 'Usa de 3 a 30 letras, números o guiones, sin espacios'),
    descripcion: textoOpcional(200),
    activo: checkbox,

    tipoDescuento: z.enum(['ninguno', 'porcentaje', 'monto']),
    valorDescuento: z.string().trim().optional(),
    montoMinimo: pesosOpcionales,
    desde: fechaOpcional,
    hasta: fechaOpcional,
    usosMaximos: enteroOpcional,
    unoPorCliente: checkbox,
    aplicaEnTemporada: checkbox,

    referenteNombre: textoOpcional(80),
    referenteTelefono: textoOpcional(20),
    referenteLugar: textoOpcional(80),
    tipoComision: z.enum(['ninguna', 'porcentaje', 'monto']),
    valorComision: z.string().trim().optional(),
  })
  .superRefine((d, ctx) => {
    const revisar = (tipo: string, valor: string | undefined, campo: 'valorDescuento' | 'valorComision') => {
      if (tipo === 'porcentaje' && !(/^\d+$/.test(valor ?? '') && Number(valor) >= 1 && Number(valor) <= 100)) {
        ctx.addIssue({ code: 'custom', path: [campo], message: 'Escribe un porcentaje entre 1 y 100' })
      }
      if (tipo === 'monto' && !(/^\d+(\.\d{1,2})?$/.test(valor ?? '') && Number(valor) > 0)) {
        ctx.addIssue({ code: 'custom', path: [campo], message: 'Escribe un monto mayor a 0' })
      }
    }
    revisar(d.tipoDescuento, d.valorDescuento, 'valorDescuento')
    revisar(d.tipoComision, d.valorComision, 'valorComision')

    if (d.tipoDescuento === 'ninguno' && d.tipoComision === 'ninguna') {
      ctx.addIssue({ code: 'custom', path: ['tipoDescuento'], message: 'El código debe dar un descuento, una comisión o ambos' })
    }
    if (d.tipoComision !== 'ninguna' && !d.referenteNombre) {
      ctx.addIssue({ code: 'custom', path: ['referenteNombre'], message: 'Indica a quién se le paga la comisión' })
    }
    if (d.desde && d.hasta && d.desde > d.hasta) {
      ctx.addIssue({ code: 'custom', path: ['hasta'], message: 'Debe ser igual o posterior a la fecha de inicio' })
    }
  })
  .transform(({ valorDescuento, valorComision, montoMinimo, ...d }) => {
    // Porcentaje se guarda tal cual; monto se guarda en centavos
    const valor = (tipo: string, v?: string) =>
      tipo === 'porcentaje' ? Number(v) : tipo === 'monto' ? Math.round(Number(v) * 100) : 0
    return {
      ...d,
      valorDescuento: valor(d.tipoDescuento, valorDescuento),
      valorComision: valor(d.tipoComision, valorComision),
      montoMinimoCentavos: montoMinimo,
    }
  })