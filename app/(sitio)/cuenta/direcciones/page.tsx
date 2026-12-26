import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { BorrarDireccion } from '@/components/sitio/cuenta/BorrarDireccion'
import { LUGARES } from '@/lib/lugares'
import { mostrarTelefono } from '@/lib/telefonos'
import { obtenerSesion } from '@/lib/permisos'
import { listarDirecciones } from '@/server/consultas/cuenta/direcciones'

export const metadata: Metadata = { title: 'Mis direcciones', robots: { index: false } }

async function Contenido() {
  const sesion = await obtenerSesion()
  if (!sesion) redirect('/cuenta/entrar?volver=/cuenta/direcciones')

  const direcciones = await listarDirecciones(sesion.user.id)

  if (direcciones.length === 0) {
    return (
      <div className="rounded-tarjeta border-2 border-dashed border-borde px-6 py-12 text-center">
        <p className="font-titulos text-xl text-texto">Aún no tienes direcciones guardadas</p>
        <p className="mt-1 text-sm text-texto-suave">
          Al hacer un pedido, marca “Guardar esta dirección” y la próxima vez solo tendrás que elegirla.
        </p>
        <Link href="/catalogo" className="mt-5 inline-block text-sm font-semibold text-primario hover:underline">
          Ver catálogo →
        </Link>
      </div>
    )
  }

  return (
    <ul className="space-y-3">
      {direcciones.map((d) => {
        const nombre = d.alias || d.destinatarioNombre
        return (
          <li key={d.id} className="flex gap-4 rounded-tarjeta border border-borde bg-superficie p-4 sm:p-5">
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <p className="font-semibold text-texto">{nombre}</p>
              <p className="text-texto-suave">
                Para {d.destinatarioNombre} · {mostrarTelefono(d.destinatarioTelefono)}
              </p>
              <p className="text-texto-suave">
                {d.calle}, {d.colonia.nombre}, C.P. {d.colonia.cp}
              </p>
              {d.tipoLugar !== 'casa' && d.nombreLugar && (
                <p className="text-texto-suave">
                  {LUGARES[d.tipoLugar as keyof typeof LUGARES]?.texto}: {d.nombreLugar}
                  {d.detalleLugar && ` · ${d.detalleLugar}`}
                </p>
              )}
              {!d.colonia.conCobertura && (
                <p className="text-xs font-medium text-red-700">Por ahora no tenemos entregas en esta colonia.</p>
              )}
            </div>
            <div className="shrink-0">
              <BorrarDireccion id={d.id} nombre={nombre} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default function DireccionesPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 sm:px-6 sm:pt-12">
      <h1 className="mb-1 font-titulos text-3xl font-semibold text-texto">Mis direcciones</h1>
      <p className="mb-6 text-sm text-texto-suave">Las direcciones que guardaste para tus entregas.</p>
      <Suspense fallback={<div className="h-40 animate-pulse rounded-tarjeta bg-borde" />}>
        <Contenido />
      </Suspense>
    </div>
  )
}