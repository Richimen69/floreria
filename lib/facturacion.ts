// Régimen fiscal del receptor (catálogo c_RegimenFiscal del SAT)
export const REGIMENES_FISCALES: Record<string, string> = {
  '601': 'General de Ley Personas Morales',
  '603': 'Personas Morales con Fines no Lucrativos',
  '605': 'Sueldos y Salarios e Ingresos Asimilados a Salarios',
  '606': 'Arrendamiento',
  '607': 'Régimen de Enajenación o Adquisición de Bienes',
  '608': 'Demás ingresos',
  '610': 'Residentes en el Extranjero sin Establecimiento Permanente en México',
  '611': 'Ingresos por Dividendos (socios y accionistas)',
  '612': 'Personas Físicas con Actividades Empresariales y Profesionales',
  '614': 'Ingresos por intereses',
  '615': 'Régimen de los ingresos por obtención de premios',
  '616': 'Sin obligaciones fiscales',
  '620': 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos',
  '621': 'Incorporación Fiscal',
  '622': 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras',
  '623': 'Opcional para Grupos de Sociedades',
  '624': 'Coordinados',
  '625': 'Actividades Empresariales con ingresos a través de Plataformas Tecnológicas',
  '626': 'Régimen Simplificado de Confianza',
}

// Uso del CFDI más comunes para una compra de flores y regalos
export const USOS_CFDI: Record<string, string> = {
  G03: 'Gastos en general',
  G01: 'Adquisición de mercancías',
  S01: 'Sin efectos fiscales',
}

// RFC: 12 caracteres (persona moral) o 13 (persona física)
const PATRON_RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/
const RFC_GENERICOS = ['XAXX010101000', 'XEXX010101000'] // público en general y extranjeros

export function normalizarRfc(rfc: string) {
  return rfc.trim().toUpperCase().replace(/[\s-]/g, '')
}

export function validarRfc(rfc: string): string | null {
  const r = normalizarRfc(rfc)
  if (!PATRON_RFC.test(r)) return 'Revisa el RFC: debe tener 12 o 13 caracteres, como aparece en tu constancia'
  if (RFC_GENERICOS.includes(r)) return 'Ese RFC es genérico; escribe tu RFC personal o el de tu empresa'
  return null
}