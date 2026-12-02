'use client'

import { useEffect } from 'react'

// Mientras la portada está en pantalla, marca <html data-portada-activa>;
// al bajar, marca data-bajo. Al salir de Inicio (aunque la pantalla quede oculta), quita ambas.
export function ObservadorPortada() {
  useEffect(() => {
    const raiz = document.documentElement
    raiz.setAttribute('data-portada-activa', '')
    const revisar = () => raiz.toggleAttribute('data-bajo', window.scrollY > 40)
    revisar()
    window.addEventListener('scroll', revisar, { passive: true })
    return () => {
      window.removeEventListener('scroll', revisar)
      raiz.removeAttribute('data-portada-activa')
      raiz.removeAttribute('data-bajo')
    }
  }, [])

  return null
}