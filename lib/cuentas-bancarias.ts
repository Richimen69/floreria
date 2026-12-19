// Validación y formato de los datos bancarios de los vendedores (sirve en el navegador y en el servidor)

export const soloDigitos = (valor: string) => valor.replace(/\D/g, '')

// CLABE: 18 dígitos; el último es verificador (pesos 3, 7, 1)
export function clabeValida(clabe: string) {
  if (!/^\d{18}$/.test(clabe)) return false
  const pesos = [3, 7, 1]
  let suma = 0
  for (let i = 0; i < 17; i++) suma += (Number(clabe[i]) * pesos[i % 3]) % 10
  return (10 - (suma % 10)) % 10 === Number(clabe[17])
}

// Tarjeta de débito: 16 dígitos con verificación de Luhn
export function tarjetaValida(tarjeta: string) {
  if (!/^\d{16}$/.test(tarjeta)) return false
  let suma = 0
  for (let i = 0; i < 16; i++) {
    let d = Number(tarjeta[15 - i])
    if (i % 2 === 1) {
      d *= 2
      if (d > 9) d -= 9
    }
    suma += d
  }
  return suma % 10 === 0
}

export const enmascarar = (numero: string) => `•••• ${numero.slice(-4)}`

export const formatearClabe = (c: string) => `${c.slice(0, 3)} ${c.slice(3, 6)} ${c.slice(6, 17)} ${c.slice(17)}`

export const formatearTarjeta = (t: string) => t.replace(/(\d{4})(?=\d)/g, '$1 ')
