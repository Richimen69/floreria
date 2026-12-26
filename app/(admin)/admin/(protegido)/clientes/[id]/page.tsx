import Link from 'next/link'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { EsqueletoFormulario } from '@/components/admin/comun/EsqueletoFormulario'
import { REGIMENES_FISCALES, USOS_CFDI } from '@/lib/facturacion'
import { fechaLarga } from '@/lib/fechas'
import { LUGARES, type TipoLugar } from '@/lib/lugares'
import { ESTADOS_PAGO, ESTADOS_TRABAJO, METODOS_PAGO, whatsappMexico } from '@/lib/pedidos'
import { requireAdmin } from '@/lib/permisos'
import { formatearPrecio } from '@/lib/utils'
import { obtenerClienteAdmin, obtenerInvitadoAdmin } from '@/server/consultas/clientes/clientes'
import { AjustePuntos } from '@/components/admin/clientes/AjustePuntos'
import { TIPOS_MOVIMIENTO } from '@/lib/puntos'
import { mostrarTelefono } from '@/lib/telefonos'
import { movimientosDe, saldoPuntos } from '@/server/puntos'

// /admin/clientes/<id> para clientes con cuenta; /admin/clientes/invitado?correo=… para invitados
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ correo?: string }> }

const formatoFecha = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'America/Mexico_City' })

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-4 text-sm sm:p-5">
      <h2 className="font-titulos text-lg font-semibold text-texto">{titulo}</h2>
      {children}
    </section>
  )
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-tarjeta border border-borde bg-superficie p-4">
      <p className="text-xs text-texto-suave">{etiqueta}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-texto">{valor}</p>
    </div>
  )
}

function Etiqueta({ clase, children }: { clase: string; children: React.ReactNode }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${clase}`}>{children}</span>
}

async function Contenido({ params, searchParams }: Props) {
  await requireAdmin()

  const { id } = await params
  let c
  if (id === 'invitado') {
    const correo = String((await searchParams).correo ?? '').trim()
    if (!correo || correo.length > 254 || !correo.includes('@')) notFound()
    c = await obtenerInvitadoAdmin(correo)
  } else {
    if (!/^[\w-]{1,64}$/.test(id)) notFound()
    c = await obtenerClienteAdmin(id)
  }
  if (!c) notFound()

  // Cashback (solo clientes con cuenta). El saldo primero: de paso registra los vencidos
  const puntos = c.invitado ? null : { saldo: await saldoPuntos(c.id), movimientos: await movimientosDe(c.id, 15) }

  const whatsapp = whatsappMexico(c.telefono, `Hola ${c.nombre}, te escribimos de la florería.`)

  return (
    <div>
      <EncabezadoPagina
        titulo={c.nombre}
        volver={{ href: '/admin/clientes', texto: 'Clientes' }}
        descripcion={
          c.invitado
            ? `Invitado (compra sin cuenta) · primer pedido el ${formatoFecha.format(c.registradoEn)}`
            : `Cliente desde el ${formatoFecha.format(c.registradoEn)}`
        }
      />

      <div className="max-w-5xl space-y-5">
        {/* Resumen */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Dato etiqueta="Pedidos" valor={`${c.resumen.numPedidos}${c.resumen.numPagados !== c.resumen.numPedidos ? ` (${c.resumen.numPagados} pagados)` : ''}`} />
          <Dato etiqueta="Total pagado" valor={formatearPrecio(c.resumen.totalPagadoCentavos)} />
          <Dato etiqueta="Ticket promedio" valor={c.resumen.numPagados ? formatearPrecio(c.resumen.ticketPromedioCentavos) : '—'} />
          <Dato etiqueta="Último pedido" valor={c.resumen.ultimoPedidoEn ? formatoFecha.format(c.resumen.ultimoPedidoEn) : '—'} />
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Pedidos */}
          <Seccion titulo="Pedidos">
            {c.pedidos.length === 0 ? (
              <p className="text-texto-suave">Todavía no ha hecho pedidos.</p>
            ) : (
              <ul className="-mx-4 divide-y divide-borde border-y border-borde sm:-mx-5">
                {c.pedidos.map((p) => (
                  <li key={p.id}>
                    <Link href={`/admin/pedidos/${p.id}`} className="flex gap-3 px-4 py-3 hover:bg-fondo/60 sm:px-5">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-texto">{p.folio}</span>
                          <Etiqueta clase={ESTADOS_TRABAJO[p.estadoTrabajo].clase}>{ESTADOS_TRABAJO[p.estadoTrabajo].texto}</Etiqueta>
                          <Etiqueta clase={ESTADOS_PAGO[p.estadoPago].clase}>{ESTADOS_PAGO[p.estadoPago].texto}</Etiqueta>
                        </div>
                        <p className="truncate text-sm text-texto">{p.productos}</p>
                        <p className="truncate text-xs text-texto-suave first-letter:uppercase">
                          {fechaLarga(p.fechaEntrega)}, {p.bloqueInicio}–{p.bloqueFin} · Para {p.destinatarioNombre} · {p.coloniaNombre}
                        </p>
                        <p className="text-xs text-texto-suave">
                          {METODOS_PAGO[p.metodoPago] ?? p.metodoPago}
                          {p.codigoTexto && <> · código <span className="font-mono">{p.codigoTexto}</span></>}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-texto">{formatearPrecio(p.totalCentavos)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Seccion>

          <div className="space-y-5">
            {/* Contacto */}
            <Seccion titulo="Contacto">
              {c.invitado && (
                <p className="rounded-xl bg-fondo p-2 text-xs text-texto-suave">
                  Compra como invitado: no tiene cuenta, así que no guarda direcciones ni datos de facturación. Los datos son los de su pedido más reciente.
                </p>
              )}
              <div className="space-y-1 text-texto">
                <p>
                  <a href={`mailto:${c.email}`} className="text-primario hover:underline">{c.email}</a>
                </p>
                <p>{c.telefono ? mostrarTelefono(c.telefono) : <span className="text-texto-suave">Sin celular registrado</span>}</p>
              </div>
              {whatsapp && (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-full bg-[#25d366] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">
                  WhatsApp al cliente
                </a>
              )}
              {c.legalesAceptadosEn && (
                <p className="text-xs text-texto-suave">
                  Aceptó el aviso de privacidad v{c.privacidadVersion ?? '–'} el {formatoFecha.format(c.legalesAceptadosEn)}
                </p>
              )}
            </Seccion>

            {/* Puntos (cashback) */}
            {puntos && (
              <Seccion titulo="Puntos">
                <p className="text-2xl font-semibold tabular-nums text-texto">
                  {puntos.saldo} <span className="text-sm font-normal text-texto-suave">puntos disponibles</span>
                </p>
                {puntos.movimientos.length > 0 && (
                  <ul className="space-y-1.5">
                    {puntos.movimientos.map((m) => (
                      <li key={m.id} className="flex items-start justify-between gap-3 text-xs">
                        <span className="min-w-0 text-texto-suave">
                          {TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo} · {formatoFecha.format(m.creadoEn)}
                          {m.nota && <span className="block truncate">{m.nota}</span>}
                        </span>
                        <span className={`shrink-0 font-semibold tabular-nums ${m.puntos > 0 ? 'text-green-700' : 'text-texto-suave'}`}>
                          {m.puntos > 0 ? `+${m.puntos}` : m.puntos}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <AjustePuntos usuarioId={c.id} />
              </Seccion>
            )}

            {/* Códigos usados */}
            {c.codigos.length > 0 && (
              <Seccion titulo="Códigos usados">
                <div className="flex flex-wrap gap-2">
                  {c.codigos.map((x) => (
                    <span key={x.texto} className="rounded-full border border-borde px-3 py-1 text-xs text-texto">
                      <span className="font-mono font-semibold">{x.texto}</span>
                      {x.veces > 1 && <span className="text-texto-suave"> × {x.veces}</span>}
                    </span>
                  ))}
                </div>
              </Seccion>
            )}

            {!c.invitado && (
            <>
            {/* Direcciones guardadas */}
            <Seccion titulo="Direcciones guardadas">
              {c.direcciones.length === 0 ? (
                <p className="text-texto-suave">No ha guardado direcciones.</p>
              ) : (
                <ul className="space-y-3">
                  {c.direcciones.map((d) => {
                    const lugar = LUGARES[d.tipoLugar as TipoLugar]
                    return (
                      <li key={d.id} className="rounded-xl bg-fondo p-3">
                        <p className="font-semibold text-texto">{d.alias || d.destinatarioNombre}</p>
                        <p className="text-texto-suave">
                          {d.destinatarioNombre} · {d.destinatarioTelefono}
                          <br />
                          {d.calle}, {d.coloniaNombre ?? 'colonia eliminada'}{d.cp && `, C.P. ${d.cp}`}
                          {d.tipoLugar !== 'casa' && lugar && d.nombreLugar && (
                            <><br />{lugar.texto}: {d.nombreLugar}</>
                          )}
                          {d.referencias && <><br />{d.referencias}</>}
                        </p>
                        <p className="mt-1 text-xs text-texto-suave">Usada por última vez el {formatoFecha.format(d.usadoEn)}</p>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Seccion>

            {/* Datos de facturación */}
            <Seccion titulo="Datos de facturación">
              {c.fiscales.length === 0 ? (
                <p className="text-texto-suave">No ha pedido factura.</p>
              ) : (
                <ul className="space-y-3">
                  {c.fiscales.map((f) => (
                    <li key={f.id} className="space-y-0.5 rounded-xl bg-fondo p-3">
                      <p className="font-mono font-semibold text-texto">{f.rfc}</p>
                      <p className="text-texto">{f.razonSocial}</p>
                      <p className="text-xs text-texto-suave">C.P. fiscal {f.cp}</p>
                      <p className="text-xs text-texto-suave">{f.regimen} · {REGIMENES_FISCALES[f.regimen] ?? ''}</p>
                      <p className="text-xs text-texto-suave">{f.uso} · {USOS_CFDI[f.uso] ?? ''}</p>
                      <p className="text-xs text-texto-suave">{f.correo}</p>
                      <p className="text-xs text-texto-suave">{f.tieneConstancia ? 'Con constancia guardada' : 'Sin constancia'}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Seccion>
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function ClienteAdminPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<EsqueletoFormulario />}>
      <Contenido params={params} searchParams={searchParams} />
    </Suspense>
  )
}