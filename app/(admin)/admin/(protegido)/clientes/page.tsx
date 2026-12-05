import Form from 'next/form'
import Link from 'next/link'
import { Suspense } from 'react'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { claseInput } from '@/components/ui/Campo'
import { whatsappMexico } from '@/lib/pedidos'
import { requireAdmin } from '@/lib/permisos'
import { formatearPrecio } from '@/lib/utils'
import {
  ORDENES_CLIENTES,
  esOrdenClientes,
  listarClientesAdmin,
  type FilaClienteAdmin,
  type OrdenClientes,
} from '@/server/consultas/clientes/clientes'

const POR_PAGINA = 25

type Params = { q?: string; orden?: string; pagina?: string }
type Props = { searchParams: Promise<Params> }

const formatoFecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' })

function Ficha({ href, activa, children }: { href: string; activa: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors ${
        activa ? 'border-primario bg-primario-suave font-semibold text-primario-oscuro' : 'border-borde bg-superficie text-texto-suave hover:border-primario/50 hover:text-texto'
      }`}
    >
      {children}
    </Link>
  )
}

function FilaCliente({ c }: { c: FilaClienteAdmin }) {
  const whatsapp = whatsappMexico(c.telefono, `Hola ${c.nombre}, te escribimos de la florería.`)

  return (
    <li className="flex items-center gap-3 p-4 hover:bg-fondo/60">
      <Link href={`/admin/clientes/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primario-suave text-sm font-semibold text-primario-oscuro">
          {c.nombre.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="truncate text-sm font-semibold text-texto">{c.nombre}</p>
          <p className="truncate text-xs text-texto-suave">
            {c.email}
            {c.telefono && ` · ${c.telefono}`}
          </p>
          <p className="text-xs text-texto-suave">
            {c.numPedidos === 0
              ? `Sin pedidos · se registró el ${formatoFecha.format(c.registradoEn)}`
              : `${c.numPedidos} pedido(s) · último el ${c.ultimoPedidoEn ? formatoFecha.format(c.ultimoPedidoEn) : '—'}`}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold text-texto">{formatearPrecio(c.totalPagadoCentavos)}</p>
          <p className="text-xs text-texto-suave">pagado</p>
        </div>
      </Link>
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden shrink-0 rounded-full bg-[#25d366] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 sm:inline-flex"
        >
          WhatsApp
        </a>
      )}
    </li>
  )
}

async function Contenido({ searchParams }: Props) {
  await requireAdmin()

  const sp = await searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const orden: OrdenClientes = esOrdenClientes(sp.orden) ? sp.orden : 'ultimo'
  const pagina = Math.max(1, Math.floor(Number(sp.pagina)) || 1)

  const { filas, total } = await listarClientesAdmin({ q, orden, pagina, porPagina: POR_PAGINA })
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA))

  // Construye la URL conservando los filtros actuales
  function url(cambios: Partial<Params>) {
    const valores: Record<string, string> = {
      q,
      orden: orden === 'ultimo' ? '' : orden,
      pagina: '',
      ...cambios,
    }
    const params = new URLSearchParams()
    for (const [clave, valor] of Object.entries(valores)) if (valor) params.set(clave, valor)
    const texto = params.toString()
    return `/admin/clientes${texto ? `?${texto}` : ''}`
  }

  return (
    <div className="space-y-4">
      {/* Buscador */}
      <Form action="/admin/clientes" className="flex gap-2">
        <input type="search" name="q" defaultValue={q} placeholder="Buscar por nombre, correo o celular…" className={claseInput} />
        {orden !== 'ultimo' && <input type="hidden" name="orden" value={orden} />}
        <button type="submit" className="shrink-0 rounded-xl border border-borde bg-superficie px-4 text-sm font-medium text-texto hover:border-primario">
          Buscar
        </button>
      </Form>

      {/* Orden */}
      <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <span className="shrink-0 text-xs text-texto-suave">Ordenar por:</span>
        {(Object.keys(ORDENES_CLIENTES) as OrdenClientes[]).map((o) => (
          <Ficha key={o} href={url({ orden: o === 'ultimo' ? '' : o })} activa={orden === o}>
            {ORDENES_CLIENTES[o]}
          </Ficha>
        ))}
      </div>

      <p className="text-sm text-texto-suave">
        {total} cliente(s)
        {q && (
          <> que coinciden con “{q}” · <Link href={url({ q: '' })} className="text-primario hover:underline">Quitar búsqueda</Link></>
        )}
      </p>

      {filas.length === 0 ? (
        <div className="rounded-tarjeta border-2 border-dashed border-borde p-12 text-center">
          <p className="font-titulos text-lg text-texto">{q ? 'No hay clientes con esa búsqueda' : 'Aún no hay clientes registrados'}</p>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-borde overflow-hidden rounded-tarjeta border border-borde bg-superficie">
            {filas.map((c) => (
              <FilaCliente key={c.id} c={c} />
            ))}
          </ul>

          {totalPaginas > 1 && (
            <nav className="flex items-center justify-between gap-3 pt-2 text-sm" aria-label="Paginación">
              {pagina > 1 ? (
                <Link href={url({ pagina: String(pagina - 1) })} className="rounded-full border border-borde px-4 py-2 text-texto hover:border-primario">← Anterior</Link>
              ) : <span />}
              <span className="text-texto-suave">Página {pagina} de {totalPaginas}</span>
              {pagina < totalPaginas ? (
                <Link href={url({ pagina: String(pagina + 1) })} className="rounded-full border border-borde px-4 py-2 text-texto hover:border-primario">Siguiente →</Link>
              ) : <span />}
            </nav>
          )}
        </>
      )}
    </div>
  )
}

export default function ClientesPage({ searchParams }: Props) {
  return (
    <div>
      <EncabezadoPagina titulo="Clientes" descripcion="Quién te compra, cuánto y cuándo fue la última vez." />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-tarjeta bg-borde" />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </div>
  )
}