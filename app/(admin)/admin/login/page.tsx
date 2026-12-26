import type { Metadata } from 'next'
import Link from 'next/link'
import { FormLogin } from '@/components/admin/comun/FormLogin'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'

export const metadata: Metadata = {
  title: 'Acceso al panel',
}

export default async function LoginPage() {
  const a = await obtenerAjustes()

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-fondo px-4 py-12">
      <div className="w-full max-w-sm">
        {/* Encabezado de marca */}
        <div className="mb-8 flex flex-col items-center text-center">
          <Link href="/" className="mb-3 inline-flex flex-col items-center gap-2">
            {a.logoUrl && (
              <img
                src={a.logoUrl}
                alt={a.nombre}
                className="h-14 w-auto object-contain sm:h-16"
              />
            )}
            <span className="font-titulos text-xl font-semibold text-texto">
              {a.nombre}
            </span>
          </Link>
          <p className="text-sm text-texto-suave">Panel de administración</p>
        </div>

        {/* Tarjeta de acceso */}
        <div className="rounded-2xl border border-borde bg-superficie p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <h1 className="font-titulos text-lg font-semibold text-texto">
              Iniciar sesión
            </h1>
            <p className="mt-1 text-sm text-texto-suave">
              Ingresa con tu cuenta de administrador
            </p>
          </div>

          <FormLogin />
        </div>

        {/* Enlace de regreso */}
        <p className="mt-6 text-center text-xs text-texto-suave">
          <Link
            href="/"
            className="transition-colors hover:text-primario hover:underline"
          >
            ← Volver a {a.nombre}
          </Link>
        </p>
      </div>
    </main>
  )
}
