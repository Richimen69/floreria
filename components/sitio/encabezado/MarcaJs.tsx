'use client'

import { useEffect } from 'react'

// Indica que JavaScript ya arrancó; desde ese momento el encabezado se guía por data-portada-activa
export function MarcaJs() {
  useEffect(() => {
    document.documentElement.setAttribute('data-js', '')
  }, [])
  return null
}