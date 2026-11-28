type ConDisenos = { imagenes: string[]; nombresDisenos: Record<string, string> | null }

export function nombreDiseno(producto: ConDisenos, url: string) {
  const nombre = producto.nombresDisenos?.[url]?.trim()
  if (nombre) return nombre
  const posicion = producto.imagenes.indexOf(url)
  return posicion >= 0 ? `Diseño ${posicion + 1}` : 'Diseño'
}