// Teléfonos de México y del extranjero (sirve en el navegador y en el servidor).
// Formato guardado: México = 10 dígitos (como siempre); extranjero = internacional con "+" (ej. +12125550123).
import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
  type CountryCode,
} from 'libphonenumber-js/min'

export type { CountryCode }

// Devuelve el teléfono en el formato que se guarda, o null si no es válido.
// Sin "+" se interpreta como número de México.
export function normalizarTelefono(valor: string): string | null {
  const texto = valor.trim()
  if (!texto) return null
  const tel = texto.startsWith('+') ? parsePhoneNumberFromString(texto) : parsePhoneNumberFromString(texto.replace(/\D/g, ''), 'MX')
  if (!tel || !tel.isValid()) return null
  return tel.country === 'MX' ? tel.nationalNumber : tel.number
}

// Separa un teléfono guardado en país y número nacional (para llenar el campo)
export function separarTelefono(guardado: string | null | undefined): { pais: CountryCode; numero: string } {
  if (guardado?.startsWith('+')) {
    const tel = parsePhoneNumberFromString(guardado)
    if (tel?.country) return { pais: tel.country, numero: tel.nationalNumber }
  }
  return { pais: 'MX', numero: guardado ?? '' }
}

// Une país y número en el valor que viaja en el formulario
export function unirTelefono(pais: CountryCode, numero: string) {
  const digitos = numero.replace(/\D/g, '')
  if (!digitos) return ''
  return pais === 'MX' ? digitos : `+${getCountryCallingCode(pais)}${digitos}`
}

// Mientras se escribe: solo dígitos y sin pasarse del largo del país (México: 10)
export function limitarDigitos(pais: CountryCode, texto: string, anterior: string) {
  const digitos = texto.replace(/\D/g, '')
  if (pais === 'MX') return digitos.slice(0, 10)
  return validatePhoneNumberLength(digitos, pais) === 'TOO_LONG' ? anterior : digitos
}

// Formato visual mientras se escribe: "744 194 1385", "(212) 555-0123"…
export function formatearEscritura(pais: CountryCode, digitos: string) {
  return digitos ? new AsYouType(pais).input(digitos) : ''
}

// Para mostrar: los extranjeros con su lada (+1 212 555 0123); los de México, igual que antes
export function mostrarTelefono(guardado: string | null | undefined) {
  if (!guardado) return ''
  if (!guardado.startsWith('+')) return guardado
  return parsePhoneNumberFromString(guardado)?.formatInternational() ?? guardado
}

// Lista de países: primero los más comunes en Acapulco, luego el resto por nombre
const FRECUENTES: CountryCode[] = ['MX', 'US', 'CA', 'ES', 'CO', 'AR', 'GT', 'CL', 'PE', 'GB', 'FR', 'DE', 'IT']

// Texto corto para el selector cerrado: "MX +52"
export const ladaCorta = (pais: CountryCode) => `${pais} +${getCountryCallingCode(pais)}`

export function listaPaises() {
  const nombres = new Intl.DisplayNames(['es'], { type: 'region' })
  const opcion = (pais: CountryCode) => {
    const nombre = nombres.of(pais) ?? pais
    return { pais, nombre, texto: `${nombre} (+${getCountryCallingCode(pais)})` }
  }
  const resto = getCountries()
    .filter((p) => !FRECUENTES.includes(p))
    .map(opcion)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  return { frecuentes: FRECUENTES.map(opcion), resto }
}
