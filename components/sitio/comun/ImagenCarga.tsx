'use client'

import Image, { type ImageProps } from 'next/image'
import { useState } from 'react'

type Props = ImageProps & {
  // Color del recuadro que pulsa mientras carga: claro sobre la página, oscuro en el visor
  fondo?: 'claro' | 'oscuro'
}

// Imagen con animación de carga: pulsa mientras llega y aparece con un desvanecido.
// Debe ir dentro de un contenedor con posición (relative/absolute) y usarse con `fill`.
export function ImagenCarga({ fondo = 'claro', priority, onLoad, onError, alt, ...props }: Props) {
  // Las imágenes prioritarias (la primera foto visible) se muestran desde el primer momento,
  // para no esconderlas mientras carga la página
  const [cargada, setCargada] = useState(Boolean(priority))

  return (
    <span className="absolute inset-0 block">
      {!cargada && (
        <span aria-hidden className={`absolute inset-0 animate-pulse ${fondo === 'oscuro' ? 'bg-white/10' : 'bg-primario-suave'}`} />
      )}
      <span className={`absolute inset-0 block transition-opacity duration-500 ${cargada ? 'opacity-100' : 'opacity-0'}`}>
        <Image
          {...props}
          alt={alt}
          priority={priority}
          // Si la foto ya estaba en caché, termina de cargar antes de que React la vea
          ref={(el) => {
            if (el?.complete && el.naturalWidth > 0) setCargada(true)
          }}
          onLoad={(e) => {
            setCargada(true)
            onLoad?.(e)
          }}
          onError={(e) => {
            setCargada(true)
            onError?.(e)
          }}
        />
      </span>
    </span>
  )
}
