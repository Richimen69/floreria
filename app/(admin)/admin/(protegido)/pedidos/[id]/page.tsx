import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { EsqueletoFormulario } from '@/components/admin/comun/EsqueletoFormulario'
import { fechaLarga } from '@/lib/fechas'
import { LUGARES } from '@/lib/lugares'
import { whatsappMexico } from '@/lib/pedidos'
import { formatearPrecio } from '@/lib/utils'
import { obtenerPedidoAdmin } from '@/server/consultas/pedidos/pedidos-admin'
import { AccionesPedido } from '@/components/admin/pedidos/AccionesPedido'
import { AdjuntarComprobante } from '@/components/admin/pedidos/AdjuntarComprobante'
import { ESTADOS_PAGO, ESTADOS_TRABAJO, DETALLES_MERCADO_PAGO } from '@/lib/pedidos'
import { urlTemporalPrivada } from '@/lib/r2'
import { MapaInteractivo } from '@/components/sitio/comun/MapaInteractivo'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { ResolverPagoMP } from '@/components/admin/pedidos/ResolverPagoMP'
import { ESTADOS_MERCADO_PAGO } from '@/lib/pedidos'
import { SubirFactura } from '@/components/admin/pedidos/SubirFactura'
import { REGIMENES_FISCALES, USOS_CFDI } from '@/lib/facturacion'
import { MOTIVOS_NO_ENTREGA, PARENTESCOS_ENTREGA } from '@/lib/entregas'
import { CambiarFechaEntrega } from '@/components/admin/pedidos/CambiarFechaEntrega'
import { ahoraEnAcapulco } from '@/server/calendario'

type Props = { params: Promise<{ id: string }> }

const formatoFechaHora = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' })

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
    return (
        <section className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-4 text-sm sm:p-5">
            <h2 className="font-titulos text-lg font-semibold text-texto">{titulo}</h2>
            {children}
        </section>
    )
}

function BotonWhatsapp({ href, texto }: { href: string | null; texto: string }) {
    if (!href) return null
    return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-full bg-[#25d366] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">
            {texto}
        </a>
    )
}

async function Contenido({ params }: Props) {
    await connection()
    const { id } = await params
    const numero = Number(id)
    if (!Number.isInteger(numero)) notFound()
    const ahora = await ahoraEnAcapulco()
    const p = await obtenerPedidoAdmin(numero)
    if (!p) notFound()
    const urlComprobante = p.comprobanteKey ? await urlTemporalPrivada(p.comprobanteKey) : null

    const lugar = LUGARES[p.tipoLugar]

    const ajustes = await obtenerAjustes()

    // Comprobante de pago: lo sube el cliente o lo adjunta la florería (transferencia y WhatsApp)
    const comprobante = (
        <div className="space-y-2">
            {urlComprobante ? (
                <>
                    {p.comprobanteTipo?.startsWith('image/') ? (
                        <a href={urlComprobante} target="_blank" rel="noopener noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={urlComprobante} alt="Comprobante de pago" className="max-h-96 w-full rounded-xl border border-borde object-contain" />
                        </a>
                    ) : (
                        <a href={urlComprobante} target="_blank" rel="noopener noreferrer" className="font-medium text-primario hover:underline">
                            Abrir comprobante (PDF)
                        </a>
                    )}
                    {p.comprobanteSubidoEn && <p className="text-xs text-texto-suave">Subido {formatoFechaHora.format(p.comprobanteSubidoEn)}</p>}
                    {p.estadoPago === 'en_revision' && (
                        <p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-900">
                            Antes de registrar el pago, confirma en tu banca en línea (o en caja) que llegó el monto exacto. Los comprobantes pueden alterarse.
                        </p>
                    )}
                </>
            ) : (
                <p className="text-texto-suave">{p.estadoPago === 'pendiente' ? 'El cliente aún no sube su comprobante.' : 'Sin comprobante.'}</p>
            )}
            <AdjuntarComprobante pedidoId={p.id} reemplazar={Boolean(p.comprobanteKey)} />
        </div>
    )
    const hayUbicacion = p.entregaLatitud != null && p.entregaLongitud != null

    return (
        <div>
            <EncabezadoPagina
                titulo={`Pedido ${p.folio}`}
                volver={{ href: '/admin/pedidos', texto: 'Pedidos' }}
                descripcion={`Recibido ${formatoFechaHora.format(p.creadoEn)} · origen: ${p.origen}`}
            />

            <div className="grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-5">
                    <Seccion titulo="Entrega">
                        <p className="text-base font-semibold text-texto first-letter:uppercase">{fechaLarga(p.fechaEntrega)} · {p.bloqueInicio} a {p.bloqueFin}</p>
                        {p.estadoTrabajo !== 'entregado' && p.estadoTrabajo !== 'cancelado' && (
                            <CambiarFechaEntrega pedidoId={p.id} hoy={ahora.fecha} resaltar={p.estadoTrabajo === 'reprogramacion'} />
                        )}
                        <div className="space-y-1 text-texto">
                            <p><span className="text-texto-suave">Recibe:</span> {p.destinatarioNombre} · {p.destinatarioTelefono}</p>
                            <p><span className="text-texto-suave">Dirección:</span> {p.calle}, {p.coloniaNombre}, C.P. {p.cp}</p>
                            {p.referencias && <p><span className="text-texto-suave">Referencias:</span> {p.referencias}</p>}
                            <p><span className="text-texto-suave">Zona:</span> {p.zonaNombre}</p>
                            {p.tipoLugar !== 'casa' && (
                                <p className="rounded-xl bg-amber-50 p-2 text-amber-900">
                                    <strong>{lugar.texto}:</strong> {p.nombreLugar}
                                    {p.detalleLugar && ` · ${p.detalleLugar}`}
                                    {p.relacionLugar && ` · ${lugar.relaciones?.[p.relacionLugar] ?? ''}`}
                                </p>
                            )}
                        </div>
                        <BotonWhatsapp href={whatsappMexico(p.destinatarioTelefono)} texto="WhatsApp a quien recibe" />
                        {p.legalesAceptadosEn && (
                            <p className="text-xs text-texto-suave">
                                Aceptó términos v{p.versionTerminos ?? '–'}, cancelaciones v{p.versionCancelaciones ?? '–'} y
                                privacidad v{p.versionPrivacidad ?? '–'} el {formatoFechaHora.format(p.legalesAceptadosEn)}
                            </p>
                        )}

                        {hayUbicacion ? (
                            <div className="space-y-2">
                                <MapaInteractivo
                                    latitud={p.entregaLatitud!}
                                    longitud={p.entregaLongitud!}
                                    nombre={`Entrega para ${p.destinatarioNombre ?? ''}`}
                                    direccion={`${p.calle ?? ''}, ${p.coloniaNombre ?? ''}`}
                                    colores={{ primario: ajustes.colorPrimario, acento: ajustes.colorAcento, fondo: ajustes.colorFondo }}
                                />
                                <div className="flex flex-wrap gap-2">
                                    <a
                                        href={`https://www.google.com/maps/dir/?api=1&destination=${p.entregaLatitud},${p.entregaLongitud}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="rounded-full border border-borde px-3 py-1.5 text-xs font-semibold text-texto hover:border-primario"
                                    >
                                        Ruta en Google Maps
                                    </a>
                                    <a
                                        href={`https://waze.com/ul?ll=${p.entregaLatitud},${p.entregaLongitud}&navigate=yes`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="rounded-full border border-borde px-3 py-1.5 text-xs font-semibold text-texto hover:border-primario"
                                    >
                                        Abrir en Waze
                                    </a>
                                </div>
                            </div>
                        ) : (
                            <p className="text-xs text-texto-suave">El cliente no marcó ubicación en el mapa; guíate por la dirección y referencias.</p>
                        )}
                        <a
                            href={`/admin/pedidos/${p.id}/hoja`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full bg-texto px-4 py-2 text-xs font-semibold text-fondo hover:opacity-90"
                        >
                            🖨 Imprimir hoja de entrega
                        </a>
                    </Seccion>

                    {(p.entregadoEn || p.intentoFallidoEn) && (
                        <section className="space-y-4 rounded-tarjeta border border-borde bg-superficie p-5 text-sm">
                            <h2 className="font-titulos text-lg font-semibold text-texto">Registro de entrega</h2>

                            {p.intentoFallidoEn && (
                                <div className="space-y-2 rounded-xl border-2 border-red-200 bg-red-50 p-4 text-red-900">
                                    <p className="font-semibold">
                                        No entregado · {formatoFechaHora.format(p.intentoFallidoEn)}
                                    </p>
                                    <p>Motivo: {MOTIVOS_NO_ENTREGA[p.noEntregaMotivo ?? ''] ?? 'no especificado'}</p>
                                    {p.noEntregaNota && <p>Nota: {p.noEntregaNota}</p>}
                                    {p.estadoTrabajo === 'reprogramacion' && p.reprogramarHasta && (
                                        <p className="font-semibold">El cliente puede elegir nueva fecha hasta el {fechaLarga(p.reprogramarHasta)}.</p>
                                    )}
                                    {p.noEntregaFotoKey && (
                                        <a href={`/admin/pedidos/${p.id}/archivo?tipo=no-entrega`} target="_blank" rel="noopener noreferrer">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={`/admin/pedidos/${p.id}/archivo?tipo=no-entrega`} alt="Foto del intento de entrega" className="mt-1 max-h-60 rounded-lg object-cover" />
                                        </a>
                                    )}
                                </div>
                            )}

                            {p.entregadoEn && (
                                <div className="space-y-2 rounded-xl border-2 border-green-200 bg-green-50 p-4 text-green-900">
                                    <p className="font-semibold">Entregado · {formatoFechaHora.format(p.entregadoEn)}</p>
                                    {p.entregaRecibio && (
                                        <p>
                                            Recibió: {p.entregaRecibio}
                                            {p.entregaParentesco && ` (${PARENTESCOS_ENTREGA[p.entregaParentesco] ?? p.entregaParentesco})`}
                                        </p>
                                    )}
                                    {p.entregaNota && <p>Notas (las ve el cliente): {p.entregaNota}</p>}
                                    {p.entregaFotoKey && (
                                        <a href={`/admin/pedidos/${p.id}/archivo?tipo=entrega`} target="_blank" rel="noopener noreferrer">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={`/admin/pedidos/${p.id}/archivo?tipo=entrega`} alt="Foto de la entrega" className="mt-1 max-h-80 rounded-lg object-cover" />
                                        </a>
                                    )}
                                </div>
                            )}
                        </section>
                    )}

                    <Seccion titulo="Productos">
                        <ul className="space-y-3">
                            {p.items.map((i) => (
                                <li key={i.id} className="space-y-2">
                                    <div className="flex items-center gap-3">
                                        <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-primario-suave">
                                            {i.imagen && (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img src={i.imagen} alt="" className="h-full w-full object-cover" />
                                            )}
                                        </span>
                                        <span className="min-w-0 flex-1 text-texto">
                                            <strong>{i.cantidad} ×</strong> {i.nombre}
                                            {i.disenoNombre && <span className="block text-xs font-medium text-primario">Diseño: {i.disenoNombre}</span>}
                                        </span>
                                        <span className="shrink-0 text-texto">{formatearPrecio(i.subtotalCentavos)}</span>
                                    </div>
                                    {i.fichaTecnica && (
                                        <div className="ml-15 rounded-xl bg-fondo p-3 text-xs text-texto">
                                            <p className="mb-1 font-semibold uppercase tracking-wide text-texto-suave">Ficha técnica</p>
                                            <p className="whitespace-pre-line">{i.fichaTecnica}</p>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                        <div className="space-y-1 border-t border-borde pt-3">
                            <div className="flex justify-between text-texto-suave"><span>Productos</span><span>{formatearPrecio(p.subtotalCentavos)}</span></div>
                            <div className="flex justify-between text-texto-suave"><span>Envío</span><span>{formatearPrecio(p.envioCentavos)}</span></div>
                            {p.descuentoCentavos > 0 && (
                                <div className="flex justify-between text-green-700">
                                    <span>Descuento{p.codigoTexto ? ` (${p.codigoTexto})` : ''}</span>
                                    <span>−{formatearPrecio(p.descuentoCentavos)}</span>
                                </div>
                            )}
                            {p.puntosUsados > 0 && (
                                <div className="flex justify-between text-green-700">
                                    <span>Puntos usados ({p.puntosUsados})</span>
                                    <span>−{formatearPrecio(p.puntosUsados * 100)}</span>
                                </div>
                            )}
                            <div className="flex justify-between text-base font-semibold text-texto"><span>Total</span><span>{formatearPrecio(p.totalCentavos)}</span></div>
                        </div>
                    </Seccion>

                    <Seccion titulo="Tarjeta">
                        {p.tarjetaEnBlanco ? (
                            <p className="text-texto-suave">Tarjeta en blanco</p>
                        ) : p.mensajeTarjeta ? (
                            <div className="rounded-xl bg-amber-50 p-4 text-stone-800">
                                {p.paraTarjeta && <p className="text-xs text-stone-600">Para: {p.paraTarjeta}</p>}
                                <p className="mt-1 whitespace-pre-line font-titulos text-lg">{p.mensajeTarjeta}</p>
                                <p className="mt-2 text-sm text-stone-600">{p.anonimo ? '— Anónimo' : p.firmaTarjeta && `— ${p.firmaTarjeta}`}</p>
                            </div>
                        ) : (
                            <p className="text-texto-suave">Sin mensaje</p>
                        )}
                        {p.notas && <p className="rounded-xl bg-fondo p-3 text-texto"><strong>Notas del cliente:</strong> {p.notas}</p>}
                    </Seccion>
                </div>

                <div className="space-y-5">
                    {p.metodoPago === 'mercadopago' ? (
                        <Seccion titulo="Pago con Mercado Pago">
                            <dl className="space-y-1.5 text-sm">
                                <div className="flex justify-between gap-3">
                                    <dt className="text-texto-suave">Monto</dt>
                                    <dd className="font-semibold text-texto">{formatearPrecio(p.totalCentavos)}</dd>
                                </div>
                                <div className="flex justify-between gap-3">
                                    <dt className="text-texto-suave">Estado en Mercado Pago</dt>
                                    <dd className="text-texto">{p.mpEstado ? (ESTADOS_MERCADO_PAGO[p.mpEstado] ?? p.mpEstado) : 'Sin intentos de pago'}</dd>
                                </div>
                                {p.mpPagoId && (
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-texto-suave">Operación</dt>
                                        <dd className="font-mono text-texto">#{p.mpPagoId}</dd>
                                    </div>
                                )}
                                {p.mpDetalle && (
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-texto-suave">Detalle</dt>
                                        <dd className="text-right text-xs text-texto-suave">{DETALLES_MERCADO_PAGO[p.mpDetalle] ?? p.mpDetalle}</dd>
                                    </div>
                                )}
                            </dl>

                            <p className="mt-3 text-xs text-texto-suave">
                                Se confirma solo. Para ver el pago o devolver el dinero, búscalo en Mercado Pago → Actividad con el número de operación.
                            </p>

                            {p.pagoTardio && (
                                <div className="mt-4 space-y-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                                    <p className="font-semibold">Este pago necesita revisión</p>
                                    <p className="text-xs">
                                        Revisa el historial: puede ser un pago que llegó cuando el pedido ya había vencido, un pago duplicado, un monto que no coincide o un contracargo.
                                        Decide si reprogramas el pedido o devuelves el dinero desde Mercado Pago, y después márcalo como resuelto.
                                    </p>
                                    <ResolverPagoMP id={p.id} />
                                </div>
                            )}
                        </Seccion>
                    ) : p.metodoPago === 'whatsapp' ? (
                        <Seccion titulo="Pago acordado por WhatsApp">
                            <div className="space-y-1">
                                <p><span className="text-texto-suave">Monto a cobrar:</span> <strong>{formatearPrecio(p.totalCentavos)}</strong></p>
                                <p><span className="text-texto-suave">Folio:</span> <span className="font-mono">{p.folio}</span></p>
                                {p.pagoVenceEn && p.estadoPago === 'pendiente' && (
                                    <p><span className="text-texto-suave">Plazo hasta:</span> {formatoFechaHora.format(p.pagoVenceEn)}</p>
                                )}
                            </div>
                            {p.estadoPago === 'pendiente' && (
                                <p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-900">
                                    El cliente debe escribirte por WhatsApp para acordar el pago. Cuando lo recibas (y lo confirmes en tu banco o en caja),
                                    márcalo como <strong>Pagado</strong> en Estado. Si no se paga antes del plazo, el pedido se cancela solo.
                                </p>
                            )}
                            <BotonWhatsapp
                                href={whatsappMexico(
                                    p.compradorTelefono,
                                    `Hola ${p.compradorNombre}, te escribimos de la florería para acordar el pago de tu pedido ${p.folio} por ${formatearPrecio(p.totalCentavos)}.`,
                                )}
                                texto="Escribir al cliente para cobrar"
                            />
                            {comprobante}
                        </Seccion>
                    ) : (
                        <Seccion titulo="Pago por transferencia">
                            <div className="space-y-1">
                                <p><span className="text-texto-suave">Monto esperado:</span> <strong>{formatearPrecio(p.totalCentavos)}</strong></p>
                                <p><span className="text-texto-suave">Concepto:</span> <span className="font-mono">{p.folio}</span></p>
                                {p.pagoVenceEn && p.estadoPago === 'pendiente' && (
                                    <p><span className="text-texto-suave">Plazo hasta:</span> {formatoFechaHora.format(p.pagoVenceEn)}</p>
                                )}
                                {p.motivoRechazo && <p className="text-red-700">Rechazado: {p.motivoRechazo}</p>}
                            </div>

                            {comprobante}
                        </Seccion>
                    )}

                    <Seccion titulo="Estado">
                        <AccionesPedido
                            pedidoId={p.id}
                            estadoPago={p.estadoPago}
                            estadoTrabajo={p.estadoTrabajo}
                            metodoPago={p.metodoPago}
                            parentescos={PARENTESCOS_ENTREGA}
                            destinatarioNombre={p.destinatarioNombre ?? ''}
                            entrega={
                                p.entregadoEn
                                    ? { recibio: p.entregaRecibio ?? '', parentesco: p.entregaParentesco ?? '', nota: p.entregaNota ?? '' }
                                    : null
                            }
                            tieneFotoEntrega={Boolean(p.entregaFotoKey)}
                        />
                    </Seccion>
                    <Seccion titulo="Cliente">
                        <p className="text-texto">{p.compradorNombre}</p>
                        {p.creadoPorVendedor && (
                            <p className="rounded-xl bg-sky-50 p-2 text-xs text-sky-900">
                                Pedido capturado por el vendedor del código <span className="font-mono font-semibold">{p.codigoTexto}</span> para este cliente.
                            </p>
                        )}
                        <p className="text-texto-suave">{p.compradorTelefono}{p.compradorEmail && ` · ${p.compradorEmail}`}</p>
                        {p.codigoTexto && (
                            <p className="text-xs text-texto-suave">
                                Código <span className="font-mono font-semibold text-texto">{p.codigoTexto}</span>
                                {p.comisionCentavos > 0 && <> · comisión de {formatearPrecio(p.comisionCentavos)}</>}
                            </p>
                        )}
                        {p.puntosPorGanar > 0 && (
                            <p className="text-xs text-texto-suave">
                                Cashback: <strong className="text-texto">{p.puntosPorGanar} puntos</strong>{' '}
                                {p.puntosAcreditadosEn ? `acreditados el ${formatoFechaHora.format(p.puntosAcreditadosEn)}` : 'se acreditan al entregar'}
                            </p>
                        )}
                        {p.puntosUsados > 0 && (
                            <p className="text-xs text-texto-suave">
                                Usó <strong className="text-texto">{p.puntosUsados} puntos</strong>
                                {p.puntosDevueltosEn && ` · devueltos el ${formatoFechaHora.format(p.puntosDevueltosEn)}`}
                            </p>
                        )}
                        <BotonWhatsapp
                            href={whatsappMexico(p.compradorTelefono, `Hola ${p.compradorNombre}, te escribimos de la florería sobre tu pedido ${p.folio}.`)}
                            texto="WhatsApp al cliente"
                        />
                    </Seccion>
                    <Seccion titulo="Historial">
                        <ol className="space-y-3">
                            {p.eventos.map((e) => {
                                const nombre = (valor: string | null) =>
                                    valor ? ((ESTADOS_TRABAJO as Record<string, { texto: string }>)[valor] ?? (ESTADOS_PAGO as Record<string, { texto: string }>)[valor])?.texto ?? valor : ''
                                const texto =
                                    e.tipo === 'creado' ? 'Pedido recibido'
                                        : e.tipo === 'cancelado' ? 'Pedido cancelado'
                                            : `${e.tipo === 'pago' || e.tipo === 'vencido' ? 'Pago' : 'Trabajo'}: ${nombre(e.de)} → ${nombre(e.a)}`
                                return (
                                    <li key={e.id} className="text-xs">
                                        <p className="font-medium text-texto">{texto}</p>
                                        {e.nota && <p className="text-texto-suave">Motivo: {e.nota}</p>}
                                        <p className="text-texto-suave">{formatoFechaHora.format(e.creadoEn)}{e.usuario && ` · ${e.usuario}`}</p>
                                    </li>
                                )
                            })}
                        </ol>
                    </Seccion>
                </div>
                {p.requiereFactura && (
                    <section className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-5 text-sm">
                        <div className="flex items-center justify-between gap-3">
                            <h2 className="font-titulos text-lg font-semibold text-texto">Factura</h2>
                            <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${p.facturaEstado === 'emitida' ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-900'
                                    }`}
                            >
                                {p.facturaEstado === 'emitida' ? 'Emitida' : 'Pendiente'}
                            </span>
                        </div>

                        <dl className="space-y-1">
                            <div><dt className="inline text-texto-suave">RFC: </dt><dd className="inline font-mono font-semibold text-texto">{p.facturaRfc}</dd></div>
                            <div><dt className="inline text-texto-suave">Razón social: </dt><dd className="inline text-texto">{p.facturaRazonSocial}</dd></div>
                            <div><dt className="inline text-texto-suave">C.P. fiscal: </dt><dd className="inline text-texto">{p.facturaCp}</dd></div>
                            <div>
                                <dt className="inline text-texto-suave">Régimen: </dt>
                                <dd className="inline text-texto">{p.facturaRegimen} · {REGIMENES_FISCALES[p.facturaRegimen ?? ''] ?? ''}</dd>
                            </div>
                            <div>
                                <dt className="inline text-texto-suave">Uso CFDI: </dt>
                                <dd className="inline text-texto">{p.facturaUso} · {USOS_CFDI[p.facturaUso ?? ''] ?? ''}</dd>
                            </div>
                            <div><dt className="inline text-texto-suave">Enviar a: </dt><dd className="inline text-texto">{p.facturaCorreo}</dd></div>
                        </dl>

                        <div className="flex flex-wrap gap-2">
                            {p.facturaConstanciaKey ? (
                                <a href={`/admin/pedidos/${p.id}/archivo?tipo=constancia`} className="rounded-full border border-borde px-3 py-1.5 text-xs font-semibold text-texto hover:border-primario">
                                    Descargar constancia
                                </a>
                            ) : (
                                <span className="text-xs text-texto-suave">El cliente no subió constancia.</span>
                            )}
                            {p.facturaEstado === 'emitida' && (
                                <>
                                    <a href={`/admin/pedidos/${p.id}/archivo?tipo=pdf`} className="rounded-full border border-borde px-3 py-1.5 text-xs font-semibold text-texto hover:border-primario">PDF</a>
                                    <a href={`/admin/pedidos/${p.id}/archivo?tipo=xml`} className="rounded-full border border-borde px-3 py-1.5 text-xs font-semibold text-texto hover:border-primario">XML</a>
                                </>
                            )}
                        </div>

                        {p.estadoPago === 'pagado' ? (
                            <SubirFactura pedidoId={p.id} reemplazar={p.facturaEstado === 'emitida'} />
                        ) : (
                            <p className="text-xs text-texto-suave">Podrás subir la factura cuando el pago esté confirmado.</p>
                        )}
                    </section>
                )}
            </div>
        </div>
    )
}

export default function PedidoAdminPage({ params }: Props) {
    return (
        <Suspense fallback={<EsqueletoFormulario />}>
            <Contenido params={params} />
        </Suspense>
    )
}