import { useSyncExternalStore } from 'react'

const CLAVE = 'floreria-carrito'
const MAXIMO_POR_PRODUCTO = 20

// diseno: la URL de la foto elegida, solo en productos donde el cliente elige diseño
export type ItemCarrito = { productoId: number; cantidad: number; diseno?: string | null }

// Mismo producto + mismo diseño = mismo renglón del carrito
const mismo = (i: ItemCarrito, productoId: number, diseno?: string | null) =>
  i.productoId === productoId && (i.diseno ?? null) === (diseno ?? null)
export type EstadoCarrito = { items: ItemCarrito[]; fecha: string | null; bloque: string | null; codigo?: string | null }

const VACIO: EstadoCarrito = { items: [], fecha: null, bloque: null }

let actual: EstadoCarrito | null = null
const oyentes = new Set<() => void>()

function leer(): EstadoCarrito {
  if (actual) return actual
  try {
    const texto = localStorage.getItem(CLAVE)
    actual = texto ? { ...VACIO, ...JSON.parse(texto) } : VACIO
  } catch {
    actual = VACIO
  }
  return actual!
}

function guardar(nuevo: EstadoCarrito) {
  actual = nuevo
  try {
    localStorage.setItem(CLAVE, JSON.stringify(nuevo))
  } catch {
    // Navegación privada sin almacenamiento: el carrito vive solo en memoria
  }
  oyentes.forEach((avisar) => avisar())
}

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  // Si el carrito cambia en otra pestaña, se vuelve a leer
  const alCambiarEnOtraPestana = (e: StorageEvent) => {
    if (e.key === CLAVE) {
      actual = null
      avisar()
    }
  }
  window.addEventListener('storage', alCambiarEnOtraPestana)
  return () => {
    oyentes.delete(avisar)
    window.removeEventListener('storage', alCambiarEnOtraPestana)
  }
}

export const carrito = {
  agregar(productoId: number, cantidad = 1, diseno: string | null = null) {
    const e = leer()
    const existe = e.items.some((i) => mismo(i, productoId, diseno))
    const items = existe
      ? e.items.map((i) =>
        mismo(i, productoId, diseno) ? { ...i, cantidad: Math.min(i.cantidad + cantidad, MAXIMO_POR_PRODUCTO) } : i,
      )
      : [...e.items, diseno ? { productoId, cantidad, diseno } : { productoId, cantidad }]
    guardar({ ...e, items })
  },
  aplicarCodigo(codigo: string | null) {
    guardar({ ...leer(), codigo: codigo ? codigo.trim().toUpperCase() : null })
  },

  cambiarCantidad(productoId: number, cantidad: number, diseno: string | null = null) {
    if (cantidad <= 0) return carrito.quitar(productoId, diseno)
    const e = leer()
    guardar({
      ...e,
      items: e.items.map((i) =>
        mismo(i, productoId, diseno) ? { ...i, cantidad: Math.min(cantidad, MAXIMO_POR_PRODUCTO) } : i,
      ),
    })
  },

  quitar(productoId: number, diseno: string | null = null) {
    const e = leer()
    guardar({ ...e, items: e.items.filter((i) => !mismo(i, productoId, diseno)) })
  },
  elegirEntrega(fecha: string | null, bloque: string | null) {
    guardar({ ...leer(), fecha, bloque })
  },

  vaciar() {
    guardar(VACIO)
  },
}

export function useCarrito() {
  return useSyncExternalStore(suscribir, leer, () => VACIO)
}

// true solo en el navegador, después de hidratar
export function useMontado() {
  return useSyncExternalStore(
    () => () => { },
    () => true,
    () => false,
  )
}