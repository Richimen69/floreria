import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { BuscadorFecha } from '@/components/sitio/catalogo/BuscadorFecha'
import { TarjetaProducto } from '@/components/sitio/catalogo/TarjetaProducto'
import { fechaLarga, sumarDias } from '@/lib/fechas'
import { ahoraEnAcapulco } from '@/server/calendario'
import { evaluarFechaCatalogo, productosParaFecha } from '@/server/catalogo-fecha'
import { obtenerConfigCalendario } from '@/server/consultas/calendario/calendario'
import { obtenerCatalogo } from '@/server/consultas/catalogo/catalogo'

export const metadata: Metadata = { title: 'Catálogo' }

type Props = { searchParams: Promise<{ fecha?: string }> }

async function Contenido({ searchParams }: Props) {
  const { fecha: fechaParam } = await searchParams
  const fecha = fechaParam && /^\d{4}-\d{2}-\d{2}$/.test(fechaParam) ? fechaParam : null

  const [catalogo, ahora, config, evaluacion] = await Promise.all([
    obtenerCatalogo(),
    ahoraEnAcapulco(),
    obtenerConfigCalendario(),
    fecha ? evaluarFechaCatalogo(fecha) : Promise.resolve(null),
  ])

  if (catalogo.length === 0) {
    return <p className="mt-10 text-center text-texto-suave">Muy pronto tendremos nuestros arreglos aquí.</p>
  }

  const maxima = sumarDias(ahora.fecha, config.horizonteDias)

  // Con fecha disponible: cada categoría solo con lo que se puede entregar ese día
  const categorias = evaluacion?.disponible
    ? catalogo
        .map((c) => ({ ...c, productos: productosParaFecha(c.productos, evaluacion) }))
        .filter((c) => c.productos.length > 0)
    : catalogo

  const yaMostrados = new Set<number>()

  return (
    <>
      {/* Fecha de entrega */}
      <div className="mt-6 space-y-3">
        <BuscadorFecha fecha={fecha} hoy={ahora.fecha} maxima={maxima} />

        {evaluacion?.disponible && (
          <p className="text-sm text-texto-suave">
            Mostrando lo que podemos entregar el{' '}
            <strong className="capitalize text-texto">{fechaLarga(evaluacion.fecha)}</strong>
            {evaluacion.temporada && <> · precios de {evaluacion.temporada.nombre}</>}.
          </p>
        )}

        {evaluacion && !evaluacion.disponible && (
          <div className="space-y-3 rounded-tarjeta bg-primario-suave p-4 text-sm text-primario-oscuro">
            <p>
              <strong className="capitalize">{fechaLarga(evaluacion.fecha)}</strong>: {evaluacion.motivo}
            </p>
            {evaluacion.proximas.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span>Próximas fechas disponibles:</span>
                {evaluacion.proximas.map((d) => (
                  <Link
                    key={d.fecha}
                    href={`/catalogo?fecha=${d.fecha}`}
                    scroll={false}
                    className="rounded-full bg-superficie px-3 py-1.5 font-semibold capitalize text-primario hover:bg-white"
                  >
                    {fechaLarga(d.fecha)}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {evaluacion?.disponible && categorias.length === 0 ? (
        <p className="mt-8 rounded-tarjeta border-2 border-dashed border-borde p-10 text-center text-sm text-texto-suave">
          No tenemos productos que podamos preparar para esa fecha. Prueba con un día más adelante.
        </p>
      ) : (
        <>
          {/* Accesos rápidos a cada categoría */}
          <nav className="sticky top-(--alto-header) z-10 -mx-4 mt-6 border-b border-borde bg-fondo/90 py-3 backdrop-blur sm:-mx-6">
            <div className="sin-barra flex gap-2 overflow-x-auto px-4 [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-24px),transparent)] sm:px-6">
              {categorias.map((c) => (
                <a
                  key={c.id}
                  href={`#${c.slug}`}
                  className="shrink-0 rounded-full border border-borde bg-superficie px-4 py-1.5 text-sm text-texto hover:border-primario hover:text-primario"
                >
                  {c.nombre}
                </a>
              ))}
            </div>
          </nav>

          <div className="space-y-14 pt-8">
            {categorias.map((c) => (
              <section key={c.id} id={c.slug} className="scroll-mt-[calc(var(--alto-header)+4.5rem)]">
                <div className="mb-5">
                  <h2 className="font-titulos text-2xl font-semibold text-texto sm:text-3xl">{c.nombre}</h2>
                  {c.descripcion && <p className="mt-1 text-sm text-texto-suave">{c.descripcion}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
                  {c.productos.map((p) => {
                    const primeraVez = !yaMostrados.has(p.id)
                    yaMostrados.add(p.id)
                    return <TarjetaProducto key={p.id} producto={p} conTransicion={primeraVez} />
                  })}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  )
}

function Esqueleto() {
  return (
    <div className="mt-6 animate-pulse space-y-6">
      <div className="h-24 rounded-tarjeta bg-borde" />
      <div className="h-10 rounded-full bg-borde" />
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="aspect-[3/4] rounded-tarjeta bg-borde" />
        ))}
      </div>
    </div>
  )
}

export default function CatalogoPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
      <h1 className="font-titulos text-4xl font-semibold text-texto">Catálogo</h1>
      <p className="mt-1 text-texto-suave">Elige el arreglo perfecto para cada ocasión.</p>

      <Suspense fallback={<Esqueleto />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  )
}