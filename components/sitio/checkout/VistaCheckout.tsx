'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { CalendarioEntrega } from '@/components/sitio/checkout/CalendarioEntrega'
import { CronometroBloque } from '@/components/sitio/checkout/CronometroBloque'
import { PasosCheckout } from '@/components/sitio/checkout/PasosCheckout'
import { SelectorColonia } from '@/components/sitio/checkout/SelectorColonia'
import { carrito, useCarrito, useMontado } from '@/lib/carrito'
import { fechaLarga } from '@/lib/fechas'
import { LUGARES, TIPOS_LUGAR, detalleObligatorio, type TipoLugar } from '@/lib/lugares'
import { formatearPrecio } from '@/lib/utils'
import { enlaceWhatsapp } from '@/lib/whatsapp'
import { MENSAJE_CODIGO_INVITADO, esquemaDedicatoria, esquemaEntrega, esquemaFinal, esquemaInvitado, erroresDe, type ErroresCampos } from '@/lib/validaciones/checkout'
import { cotizarCarrito, type Cotizacion } from '@/server/acciones/catalogo/carrito'
import { crearPedido } from '@/server/acciones/pedidos/pedidos'
import type { ColoniaEncontrada } from '@/server/acciones/envios/colonias-publico'
import { AvisoAnticipacion } from '@/components/sitio/carrito/AvisoAnticipacion'
import { CasillaLegales } from '@/components/sitio/legales/CasillaLegales'
import { SelectorUbicacion } from '@/components/sitio/checkout/SelectorUbicacion'
import { Turnstile } from '@/components/sitio/checkout/Turnstile'
import { CampoTelefono } from '@/components/sitio/comun/CampoTelefono'
import { mostrarTelefono, normalizarTelefono } from '@/lib/telefonos'
import { maximoUsable, puntosPorGanar, type ReglasPuntos } from '@/lib/puntos'
import type { DireccionConColonia } from '@/server/consultas/cuenta/direcciones'
import { REGIMENES_FISCALES, USOS_CFDI } from '@/lib/facturacion'
import { esquemaFactura } from '@/lib/validaciones/facturacion'
import type { DatosFiscalesCliente } from '@/server/consultas/cuenta/facturacion'

const claseCampo =
    'w-full rounded-xl border border-borde bg-superficie px-3.5 py-2.5 text-base text-texto outline-none focus:border-primario focus:ring-4 focus:ring-primario/15 disabled:opacity-50 sm:text-sm'

function Campo({
    id,
    etiqueta,
    error,
    ayuda,
    ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { id: string; etiqueta: string; error?: string; ayuda?: string }) {
    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="block text-sm font-medium text-texto">{etiqueta}</label>
            <input id={id} name={id} className={claseCampo} {...props} />
            {error ? <p className="text-xs text-red-700">{error}</p> : ayuda && <p className="text-xs text-texto-suave">{ayuda}</p>}
        </div>
    )
}

function Bloque({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: React.ReactNode }) {
    return (
        <section className="space-y-4 rounded-tarjeta border border-borde bg-superficie p-4 sm:p-6">
            <div>
                <h2 className="text-lg font-semibold text-texto">{titulo}</h2>
                {descripcion && <p className="text-sm text-texto-suave">{descripcion}</p>}
            </div>
            {children}
        </section>
    )
}

type Props = {
    vendedor: { codigo: string } | null // cuenta de vendedor: su código se aplica solo
    whatsapp: string | null
    usuario: { nombre: string; email: string; telefono: string } | null // null = compra como invitado
    turnstileSiteKey: string | null // solo para invitados
    puntos: { reglas: ReglasPuntos; saldo: number } | null // cashback: solo con cuenta y activo
    cashbackActivo: boolean
    pago: { transferencia: boolean; mercadoPago: boolean; whatsapp: boolean; banco: string | null; plazoMinutos: number; plazoWhatsappMinutos: number }
    legales: { slug: string; titulo: string }[]
    direcciones: DireccionConColonia[]
    facturacion: { activa: boolean; constanciaObligatoria: boolean; aviso: string | null }
    datosFiscales: DatosFiscalesCliente[]
}

type Paso = 1 | 2 | 3

const TITULOS: Record<Paso, string> = {
    1: '¿Quién recibe y cuándo?',
    2: 'Escribe tu dedicatoria',
    3: 'Finaliza tu pedido',
}

export function VistaCheckout({ vendedor, whatsapp, usuario, turnstileSiteKey, puntos, cashbackActivo, pago, legales, direcciones, facturacion, datosFiscales }: Props) {
    const invitado = usuario === null
    const [reinicioTurnstile, setReinicioTurnstile] = useState(0)
    const [usarPuntos, setUsarPuntos] = useState(false)
    const [cantidadPuntos, setCantidadPuntos] = useState<number | null>(null) // null = el máximo
    const router = useRouter()
    const montado = useMontado()
    const estado = useCarrito()
    const formulario = useRef<HTMLFormElement>(null)
    const [textoCodigo, setTextoCodigo] = useState('')

    const [respuesta, setRespuesta] = useState<{ cotizacion: Cotizacion; desfaseMs: number } | null>(null)
    const [version, setVersion] = useState(0)
    const recotizar = useCallback(() => setVersion((v) => v + 1), [])
    const ultima = useRef(0)

    const [paso, setPaso] = useState<Paso>(1)
    const [resumen, setResumen] = useState<Record<string, string>>({})

    // Paso 1
    const [colonia, setColonia] = useState<ColoniaEncontrada | null>(null)
    const [tipoLugar, setTipoLugar] = useState<TipoLugar>('casa')
    const [relacion, setRelacion] = useState<string | null>(null)

    // Direcciones guardadas
    const [elegida, setElegida] = useState<DireccionConColonia | null>(null)
    const [versionDireccion, setVersionDireccion] = useState(0) // cambia para "reiniciar" los campos con otra dirección
    const [guardarDireccion, setGuardarDireccion] = useState(false)

    // Paso 2 (controlados para la vista previa)
    const [para, setPara] = useState('')
    const [mensajeTarjeta, setMensajeTarjeta] = useState('')
    const [firma, setFirma] = useState('')
    const [anonimo, setAnonimo] = useState(false)
    const [enBlanco, setEnBlanco] = useState(false)

    const [errores, setErrores] = useState<ErroresCampos>({})
    const [aviso, setAviso] = useState<{ texto: string; volverAlCarrito?: boolean } | null>(null)
    const [enviando, iniciar] = useTransition()

    // Facturación
    const [quiereFactura, setQuiereFactura] = useState(false)
    const [fiscal, setFiscal] = useState<DatosFiscalesCliente | null>(datosFiscales[0] ?? null)
    const [versionFiscal, setVersionFiscal] = useState(0)
    const [regimen, setRegimen] = useState(datosFiscales[0]?.regimen ?? '')
    const [uso, setUso] = useState(datosFiscales[0]?.uso ?? 'G03')

    const [metodo, setMetodo] = useState<'transferencia' | 'mercadopago' | 'whatsapp'>(
        pago.transferencia ? 'transferencia' : pago.mercadoPago ? 'mercadopago' : 'whatsapp',
    )
    const hayMetodos = pago.transferencia || pago.mercadoPago || pago.whatsapp

    // Vendedor: su código se aplica solo (una vez) y puede capturar el pedido para un cliente
    const [paraCliente, setParaCliente] = useState(false)
    const codigoAplicado = useRef(false)
    useEffect(() => {
        if (!vendedor || codigoAplicado.current || estado.items.length === 0) return
        codigoAplicado.current = true
        if (!estado.codigo) carrito.aplicarCodigo(vendedor.codigo)
    }, [vendedor, estado.items.length, estado.codigo])

    useEffect(() => {
        if (estado.items.length === 0) return
        const id = ++ultima.current
        cotizarCarrito(estado).then((r) => {
            if (id === ultima.current) setRespuesta({ cotizacion: r, desfaseMs: Date.parse(r.ahoraServidor) - Date.now() })
        })
    }, [estado, version])

    if (!montado || (estado.items.length > 0 && !respuesta)) {
        return <div className="h-96 animate-pulse rounded-tarjeta bg-borde" />
    }

    if (estado.items.length === 0) {
        return (
            <div className="rounded-tarjeta border-2 border-dashed border-borde px-6 py-16 text-center">
                <p className="font-titulos text-2xl text-texto">Tu carrito está vacío</p>
                <Link href="/catalogo" className="mt-6 inline-block rounded-full bg-primario px-6 py-3 text-sm font-semibold text-sobre-primario">
                    Ver catálogo
                </Link>
            </div>
        )
    }

    const c = respuesta!.cotizacion
    const err = (campo: string) => errores[campo]?.[0]
    const lugar = LUGARES[tipoLugar]

    const sinCobertura = colonia !== null && !colonia.conCobertura
    const envio = colonia?.conCobertura ? (colonia.costoCentavos ?? 0) : 0
    const descuento = c.descuento
    const totalSinPuntos = c.total - descuento + envio

    // Cashback (no aplica a pedidos de un vendedor para su cliente)
    const conPuntos = puntos !== null && !paraCliente
    const maxPuntos = conPuntos ? maximoUsable(puntos.reglas, puntos.saldo, totalSinPuntos) : 0
    const puntosUsados = usarPuntos ? Math.min(Math.max(1, cantidadPuntos ?? maxPuntos), maxPuntos) : 0
    const puntosGanados = conPuntos ? puntosPorGanar(puntos.reglas, c.total, descuento, puntosUsados) : 0
    const total = totalSinPuntos - puntosUsados * 100

    const whatsappSinCobertura = enlaceWhatsapp(
        whatsapp,
        `Hola, quiero hacer un pedido para entregar en la colonia ${colonia?.nombre ?? ''}:\n` +
        c.lineas.map((l) => `• ${l.cantidad} × ${l.nombre}`).join('\n'),
    )

    function usarDireccion(d: DireccionConColonia | null) {
        setElegida(d)
        setColonia(d ? d.colonia : null)
        setTipoLugar(d ? (d.tipoLugar as TipoLugar) : 'casa')
        setRelacion(d?.relacionLugar ?? null)
        setGuardarDireccion(false)
        setErrores({})
        setVersionDireccion((v) => v + 1)
    }
    function usarDatosFiscales(d: DatosFiscalesCliente | null) {
        setFiscal(d)
        setRegimen(d?.regimen ?? '')
        setUso(d?.uso ?? 'G03')
        setVersionFiscal((v) => v + 1)
    }
    const kf = (campo: string) => `${campo}-${versionFiscal}`
    function aplicarCodigo() {
        const texto = textoCodigo.trim()
        if (!texto) return
        carrito.aplicarCodigo(texto) // al cambiar el carrito, se vuelve a cotizar solo
    }
    function quitarCodigo() {
        carrito.aplicarCodigo(null)
        setTextoCodigo('')
    }
    const k = (campo: string) => `${campo}-${versionDireccion}`

    function leerFormulario() {
        return Object.fromEntries(new FormData(formulario.current!)) as Record<string, string>
    }

    // Valida solo el paso indicado
    // Valida solo el paso indicado
    function validarPaso(n: Paso) {
        const datos = leerFormulario()
        let nuevos: ErroresCampos = {}

        if (n === 1) {
            nuevos = erroresDe(esquemaEntrega.safeParse(datos))
            if (sinCobertura) nuevos.coloniaId = ['Por el momento no tenemos entregas en esta colonia']
            if (!c.dia?.disponible || !c.bloqueElegido) nuevos.fecha = ['Elige la fecha y la franja horaria de entrega']
        } else if (n === 2) {
            nuevos = erroresDe(esquemaDedicatoria.safeParse(datos))
        } else {
            // Paso 3
            nuevos = erroresDe(esquemaFinal.safeParse(datos))
            if (invitado) nuevos = { ...nuevos, ...erroresDe(esquemaInvitado.safeParse(datos)) }
            if (paraCliente) {
                if (String(datos.clienteNombre ?? '').trim().length < 2) nuevos.clienteNombre = ['Escribe el nombre de tu cliente']
                if (!normalizarTelefono(String(datos.clienteTelefono ?? ''))) nuevos.clienteTelefono = ['Escribe un celular válido de tu cliente']
                const correo = String(datos.clienteEmail ?? '').trim()
                if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) nuevos.clienteEmail = ['Correo no válido']
            }
            if (legales.length > 0 && datos.aceptaLegales !== 'on') {
                nuevos.aceptaLegales = ['Para continuar, acepta los términos']
            }
            if (facturacion.activa && datos.requiereFactura === 'on') {
                nuevos = { ...nuevos, ...erroresDe(esquemaFactura.safeParse(datos)) }
                const archivo = new FormData(formulario.current!).get('constancia')
                const subioArchivo = archivo instanceof File && archivo.size > 0
                const tieneGuardada = fiscal?.tieneConstancia && fiscal.rfc === String(datos.rfc ?? '').trim().toUpperCase()
                if (facturacion.constanciaObligatoria && !subioArchivo && !tieneGuardada) {
                    nuevos.constancia = ['Sube tu constancia de situación fiscal']
                }
            }
        }

        setErrores(nuevos)

        if (Object.keys(nuevos).length === 0) {
            setResumen(datos)
            return true
        }

        setAviso({ texto: 'Revisa los campos marcados en rojo para continuar.' })

        const primero = Object.keys(nuevos)[0]
        const idElemento = primero === 'coloniaId' ? 'buscar-colonia' : primero === 'fecha' ? 'error-fecha' : primero
        document.getElementById(idElemento)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        document.getElementById(idElemento)?.focus({ preventScroll: true })

        return false
    }

    function irA(destino: Paso) {
        if (destino > paso && !validarPaso(paso)) return
        setAviso(null)
        setPaso(destino)
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    function confirmar(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault()
        if (paso !== 3) return irA((paso + 1) as Paso)
        if (!validarPaso(3)) return

        const datos = new FormData(formulario.current!)
        datos.set('carrito', JSON.stringify(estado))
        setAviso(null)

        iniciar(async () => {
            const r = await crearPedido(datos)
            if (r.ok) {
                carrito.vaciar()
                if (r.paraCliente) {
                    router.push(`/pedido/${r.token}?compartir=1`) // el vendedor recibe el enlace para su cliente
                } else if (r.urlPago) {
                    window.location.assign(r.urlPago) // página de pago de Mercado Pago
                } else {
                    router.push(`/pedido/${r.token}`)
                }
                return
            }
            if (r.requiereCuenta) return router.push('/cuenta/entrar?volver=/checkout')

            setErrores(r.errores ?? {})
            setAviso({ texto: r.mensaje, volverAlCarrito: r.volverAlCarrito })
            if (invitado) setReinicioTurnstile((v) => v + 1) // cada verificación sirve una sola vez
            // Regresa al paso donde está el primer error
            const campos = Object.keys(r.errores ?? {})
            const camposPaso1 = [
                'destinatarioNombre', 'destinatarioTelefono', 'coloniaId', 'calle',
                'nombreLugar', 'detalleLugar', 'relacionLugar', 'fecha', 'aliasDireccion',
            ]
            const camposPaso2 = ['paraTarjeta', 'mensajeTarjeta', 'firmaTarjeta']
            if (campos.some((x) => camposPaso1.includes(x)) || r.volverAlCarrito) setPaso(1)
            else if (campos.some((x) => camposPaso2.includes(x))) setPaso(2)
            recotizar()
            window.scrollTo({ top: 0, behavior: 'smooth' })
        })
    }
    const ahoraServidor = Date.now() + respuesta!.desfaseMs
    const plazoElegido = metodo === 'whatsapp' ? pago.plazoWhatsappMinutos : pago.plazoMinutos
    const limitePago = Math.min(
        ahoraServidor + plazoElegido * 60_000,
        c.cierreBloque ? Date.parse(c.cierreBloque) : Infinity,
    )
    const minutosParaPagar = Math.max(0, Math.floor((limitePago - ahoraServidor) / 60_000))
    // Si el límite cae otro día, se muestra también la fecha
    const diaDe = (t: number) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeZone: 'America/Mexico_City' }).format(t)
    const otroDia = diaDe(limitePago) !== diaDe(ahoraServidor)
    const hasta = otroDia ? 'hasta el' : 'hasta las'
    const horaLimite = new Intl.DateTimeFormat('es-MX', {
        ...(otroDia ? { weekday: 'long', day: 'numeric', month: 'long' } : {}),
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Mexico_City',
    }).format(limitePago)
    const tiempoParaPagar =
        minutosParaPagar < 120 ? `${minutosParaPagar} min` : `${Math.floor(minutosParaPagar / 60)} h`

    return (
        <div className="space-y-8">
            <PasosCheckout actual={paso} onIr={irA} />
            <h1 className="font-titulos text-3xl font-semibold text-texto sm:text-5xl">{TITULOS[paso]}</h1>

            <form ref={formulario} onSubmit={confirmar} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
                <div className="space-y-5">
                    {aviso && (
                        <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
                            {aviso.texto}
                            {aviso.volverAlCarrito && <Link href="/carrito" className="ml-2 font-semibold underline">Volver al carrito</Link>}
                        </div>
                    )}

                    {/* ───────── Paso 1: Entrega ───────── */}
                    <div className={paso === 1 ? 'space-y-5' : 'hidden'}>
                        {direcciones.length > 0 && (
                            <Bloque titulo="Enviar a una dirección guardada">
                                <input type="hidden" name="direccionId" value={elegida?.id ?? ''} />
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {direcciones.map((d) => {
                                        const marcada = elegida?.id === d.id
                                        return (
                                            <button
                                                key={d.id}
                                                type="button"
                                                onClick={() => usarDireccion(marcada ? null : d)}
                                                aria-pressed={marcada}
                                                className={`rounded-xl border p-3 text-left text-sm transition-colors ${marcada ? 'border-primario bg-primario-suave' : 'border-borde hover:border-primario/50'
                                                    }`}
                                            >
                                                <span className="block font-semibold text-texto">{d.alias || d.destinatarioNombre}</span>
                                                <span className="block truncate text-texto-suave">{d.calle}, {d.colonia.nombre}</span>
                                                {!d.colonia.conCobertura && <span className="block text-xs text-red-700">Sin cobertura por ahora</span>}
                                            </button>
                                        )
                                    })}
                                </div>
                                {elegida && (
                                    <button type="button" onClick={() => usarDireccion(null)} className="text-sm font-medium text-primario hover:underline">
                                        Usar otra dirección
                                    </button>
                                )}
                            </Bloque>
                        )}
                        <Bloque titulo="¿Quién recibe?" descripcion="Usaremos estos datos solo para la entrega.">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Campo
                                    key={k('destinatarioNombre')}
                                    id="destinatarioNombre"
                                    etiqueta="Nombre de quien recibe"
                                    placeholder="Nombre y apellido"
                                    defaultValue={elegida?.destinatarioNombre}
                                    error={err('destinatarioNombre')}
                                />
                                <CampoTelefono
                                    key={k('destinatarioTelefono')}
                                    id="destinatarioTelefono"
                                    etiqueta="Celular de quien recibe"
                                    defaultValue={elegida?.destinatarioTelefono}
                                    error={err('destinatarioTelefono')}
                                    ayuda="Para coordinar la entrega"
                                />
                            </div>
                        </Bloque>

                        <Bloque titulo="Dirección de entrega">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="sm:col-span-2">
                                    <Campo
                                        key={k('calle')}
                                        id="calle"
                                        etiqueta="Calle y número"
                                        placeholder="Ej. Av. Costera Miguel Alemán 123"
                                        autoComplete="street-address"
                                        defaultValue={elegida?.calle}
                                        error={err('calle')}
                                    />
                                </div>
                                <SelectorColonia seleccionada={colonia} onSeleccionar={setColonia} error={err('coloniaId')} />
                                <Campo
                                    key={k('referencias')}
                                    id="referencias"
                                    etiqueta="Entre calles y referencias"
                                    placeholder="Frente a la farmacia, portón negro"
                                    defaultValue={elegida?.referencias ?? undefined}
                                    ayuda="Ayuda al repartidor a encontrar el lugar"
                                />
                                <SelectorUbicacion
                                    key={k('mapa')}
                                    inicial={elegida?.latitud != null && elegida?.longitud != null ? { lat: elegida.latitud, lng: elegida.longitud } : null}
                                    error={err('entregaLatitud') ?? err('entregaLongitud')}
                                    centro={colonia?.latitud != null && colonia?.longitud != null ? { lat: colonia.latitud, lng: colonia.longitud } : null}
                                />
                            </div>

                            <fieldset>
                                <legend className="mb-2 text-sm font-medium text-texto">Tipo de lugar</legend>
                                <input type="hidden" name="tipoLugar" value={tipoLugar} />
                                <div className="flex flex-wrap gap-2">
                                    {TIPOS_LUGAR.map((t) => (
                                        <button
                                            key={t}
                                            type="button"
                                            onClick={() => { setTipoLugar(t); setRelacion(null) }}
                                            aria-pressed={tipoLugar === t}
                                            className={`rounded-full border px-4 py-2 text-sm transition-colors ${tipoLugar === t ? 'border-primario bg-primario text-sobre-primario' : 'border-borde text-texto hover:border-primario/50'
                                                }`}
                                        >
                                            {LUGARES[t].texto}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>

                            {lugar.nombre && (
                                <div className="grid gap-4 rounded-xl bg-fondo p-4 sm:grid-cols-2">
                                    <Campo
                                        key={`nombre-${tipoLugar}-${versionDireccion}`}
                                        id="nombreLugar"
                                        etiqueta={lugar.nombre}
                                        defaultValue={elegida?.tipoLugar === tipoLugar ? (elegida.nombreLugar ?? undefined) : undefined}
                                        error={err('nombreLugar')}
                                    />
                                    {lugar.detalle && (
                                        <Campo
                                            key={`detalle-${tipoLugar}-${versionDireccion}`}
                                            id="detalleLugar"
                                            etiqueta={`${lugar.detalle.etiqueta}${detalleObligatorio(tipoLugar, relacion) ? '' : ' (opcional)'}`}
                                            defaultValue={elegida?.tipoLugar === tipoLugar ? (elegida.detalleLugar ?? undefined) : undefined}
                                            error={err('detalleLugar')}
                                        />
                                    )}
                                    {lugar.relaciones && (
                                        <fieldset className="sm:col-span-2">
                                            <legend className="mb-2 text-sm font-medium text-texto">La persona que recibe es…</legend>
                                            <div className="flex flex-wrap gap-2">
                                                {Object.entries(lugar.relaciones).map(([valor, texto]) => (
                                                    <label
                                                        key={valor}
                                                        className="cursor-pointer rounded-full border border-borde bg-superficie px-4 py-2 text-sm text-texto has-checked:border-primario has-checked:bg-primario-suave has-checked:font-semibold has-checked:text-primario-oscuro"
                                                    >
                                                        <input type="radio" name="relacionLugar" value={valor} checked={relacion === valor} onChange={() => setRelacion(valor)} className="sr-only" />
                                                        {texto}
                                                    </label>
                                                ))}
                                            </div>
                                            {err('relacionLugar') && <p className="mt-1 text-xs text-red-700">{err('relacionLugar')}</p>}
                                        </fieldset>
                                    )}
                                </div>
                            )}

                            {colonia && (
                                colonia.conCobertura ? (
                                    <p className="flex items-center gap-2 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
                                        <span aria-hidden>✓</span> Tenemos cobertura en {colonia.nombre} · Envío {envio ? formatearPrecio(envio) : 'gratis'}
                                    </p>
                                ) : (
                                    <div className="space-y-3 rounded-xl bg-primario-suave p-4 text-sm text-primario-oscuro">
                                        <p className="font-medium">Por el momento no tenemos entregas en {colonia.nombre}.</p>
                                        {whatsappSinCobertura && (
                                            <a href={whatsappSinCobertura} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-primario px-4 py-2 font-semibold text-sobre-primario">
                                                Escríbenos por WhatsApp
                                            </a>
                                        )}
                                    </div>
                                )
                            )}

                            {!invitado && (
                            <div className="space-y-3 rounded-xl border border-borde p-4">
                                <label className="flex cursor-pointer items-start gap-3 text-sm">
                                    <input
                                        type="checkbox"
                                        name="guardarDireccion"
                                        checked={guardarDireccion}
                                        onChange={(e) => setGuardarDireccion(e.target.checked)}
                                        className="mt-0.5 h-4 w-4 accent-primario"
                                    />
                                    <span className="text-texto">
                                        {elegida
                                            ? `Guardar los cambios en “${elegida.alias || elegida.destinatarioNombre}”`
                                            : 'Guardar esta dirección para mis próximas compras'}
                                    </span>
                                </label>
                                {guardarDireccion && !elegida && (
                                    <Campo
                                        id="aliasDireccion"
                                        etiqueta="Nombre para recordarla (opcional)"
                                        placeholder="Ej. Casa de mamá, Oficina"
                                        maxLength={40}
                                        error={err('aliasDireccion')}
                                    />
                                )}
                            </div>
                            )}

                        </Bloque>

                        <Bloque titulo="Fecha y horario de entrega" descripcion="Elige el día y la franja.">
                            <AvisoAnticipacion
                                dias={c.diasAnticipacion}
                                producto={c.productoAnticipacion}
                                fechaMinima={c.fechaMinima}
                                fechaElegida={estado.fecha}
                            />
                            <CalendarioEntrega items={estado.items} seleccionada={estado.fecha} onElegir={(f) => carrito.elegirEntrega(f, null)} />

                            {c.dia && !c.dia.disponible && (
                                <p className="rounded-xl bg-primario-suave p-3 text-sm text-primario-oscuro">{c.dia.motivo}</p>
                            )}

                            {c.dia?.disponible && (
                                <fieldset>
                                    <legend className="mb-2 text-sm font-medium text-texto">Franja horaria</legend>
                                    <div className="flex flex-wrap gap-2">
                                        {c.dia.bloques.map((b) => (
                                            <button
                                                key={b.clave}
                                                type="button"
                                                disabled={!b.disponible}
                                                title={b.motivo ?? undefined}
                                                onClick={() => carrito.elegirEntrega(estado.fecha, b.clave)}
                                                aria-pressed={estado.bloque === b.clave}
                                                className={`rounded-full border px-4 py-2 text-sm transition-colors ${estado.bloque === b.clave
                                                    ? 'border-primario bg-primario text-sobre-primario'
                                                    : b.disponible
                                                        ? 'border-borde text-texto hover:border-primario/50'
                                                        : 'cursor-not-allowed border-transparent bg-fondo text-texto-suave line-through'
                                                    }`}
                                            >
                                                {b.inicio} – {b.fin}
                                            </button>
                                        ))}
                                    </div>
                                    {c.dia.nota && <p className="mt-2 text-xs text-texto-suave">{c.dia.nota}</p>}
                                </fieldset>
                            )}

                            {c.cierreBloque && c.bloqueElegido && (
                                <CronometroBloque
                                    key={c.cierreBloque}
                                    cierre={c.cierreBloque}
                                    desfaseMs={respuesta!.desfaseMs}
                                    inicio={c.bloqueElegido.inicio}
                                    fin={c.bloqueElegido.fin}
                                    onVencido={recotizar}
                                />
                            )}
                            {err('fecha') && <p className="text-sm text-red-700">{err('fecha')}</p>}
                        </Bloque>
                    </div>

                    {/* ───────── Paso 2: Dedicatoria ───────── */}
                    <div className={paso === 2 ? '' : 'hidden'}>
                        <Bloque titulo="Tarjeta de dedicatoria" descripcion="Se imprime y va con el arreglo.">
                            <div className="grid gap-6 md:grid-cols-2">
                                <div className="space-y-4">
                                    <Campo id="paraTarjeta" etiqueta="Para" placeholder="Ej. Mariana" maxLength={60} value={para} onChange={(e) => setPara(e.target.value)} disabled={enBlanco} />
                                    <div className="space-y-1.5">
                                        <label htmlFor="mensajeTarjeta" className="block text-sm font-medium text-texto">Mensaje</label>
                                        <textarea
                                            id="mensajeTarjeta"
                                            name="mensajeTarjeta"
                                            rows={5}
                                            maxLength={250}
                                            value={mensajeTarjeta}
                                            onChange={(e) => setMensajeTarjeta(e.target.value)}
                                            disabled={enBlanco}
                                            className={claseCampo}
                                        />
                                        <p className={`text-xs ${err('mensajeTarjeta') ? 'text-red-700' : 'text-texto-suave'}`}>
                                            {err('mensajeTarjeta') ?? `${mensajeTarjeta.length} / 250 caracteres`}
                                        </p>
                                    </div>
                                    {!anonimo && (
                                        <Campo id="firmaTarjeta" etiqueta="Firma" placeholder="Con cariño, Ricardo" maxLength={60} value={firma} onChange={(e) => setFirma(e.target.value)} disabled={enBlanco} />
                                    )}
                                    <label className="flex cursor-pointer items-center gap-3 text-sm">
                                        <input type="checkbox" name="anonimo" checked={anonimo} onChange={(e) => setAnonimo(e.target.checked)} disabled={enBlanco} className="h-4 w-4 accent-primario" />
                                        <span className="text-texto">Anónimo</span>
                                    </label>
                                    <label className="flex cursor-pointer items-center gap-3 text-sm">
                                        <input type="checkbox" name="tarjetaEnBlanco" checked={enBlanco} onChange={(e) => setEnBlanco(e.target.checked)} className="h-4 w-4 accent-primario" />
                                        <span className="text-texto">Quiero tarjeta en blanco</span>
                                    </label>
                                </div>

                                {/* Vista previa */}
                                <div className="space-y-1.5">
                                    <span className="block text-sm font-medium text-texto">Vista previa</span>
                                    <div className="flex min-h-56 flex-col rounded-tarjeta border border-amber-200 bg-amber-50 p-6 text-stone-800">
                                        {enBlanco ? (
                                            <p className="m-auto text-sm text-stone-500">Tarjeta en blanco</p>
                                        ) : (
                                            <>
                                                {para && <p className="text-sm text-stone-600">Para: {para}</p>}
                                                <p className="mt-3 flex-1 whitespace-pre-line font-titulos text-xl leading-snug">
                                                    {mensajeTarjeta || <span className="text-stone-400">Tu mensaje aparecerá aquí</span>}
                                                </p>
                                                <div className="mt-4 flex items-end justify-between gap-3 text-sm text-stone-600">
                                                    <span>{anonimo ? '— Anónimo' : firma ? `— ${firma}` : ''}</span>
                                                    <span className="text-xs">{mensajeTarjeta.length}/250</span>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </Bloque>
                    </div>

                    {/* ───────── Paso 3: Finalizar ───────── */}
                    <div className={paso === 3 ? 'space-y-5' : 'hidden'}>
                        {vendedor && (
                            <Bloque titulo="¿Para quién es este pedido?" descripcion={`Se aplica tu código ${vendedor.codigo}.`}>
                                <div className="flex flex-wrap gap-2">
                                    {[
                                        [false, 'Para mí'],
                                        [true, 'Para un cliente'],
                                    ].map(([valor, texto]) => (
                                        <button
                                            key={String(valor)}
                                            type="button"
                                            onClick={() => setParaCliente(valor as boolean)}
                                            aria-pressed={paraCliente === valor}
                                            className={`rounded-full border px-4 py-2 text-sm transition-colors ${paraCliente === valor ? 'border-primario bg-primario text-sobre-primario' : 'border-borde text-texto hover:border-primario/50'
                                                }`}
                                        >
                                            {texto as string}
                                        </button>
                                    ))}
                                </div>
                                {paraCliente && (
                                    <div className="space-y-4">
                                        <input type="hidden" name="paraCliente" value="on" />
                                        <p className="rounded-xl bg-fondo p-3 text-sm text-texto-suave">
                                            El pedido queda a nombre de tu cliente. Al confirmar te damos un enlace para mandárselo por WhatsApp; desde ahí paga con la forma de pago que elijas abajo.
                                        </p>
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <Campo id="clienteNombre" etiqueta="Nombre de tu cliente" error={err('clienteNombre')} />
                                            <CampoTelefono id="clienteTelefono" etiqueta="Celular de tu cliente" error={err('clienteTelefono')} />
                                            <div className="sm:col-span-2">
                                                <Campo
                                                    id="clienteEmail"
                                                    etiqueta="Correo de tu cliente (opcional)"
                                                    type="email"
                                                    error={err('clienteEmail')}
                                                    ayuda="Para que reciba los avisos del pedido. Si lo dejas vacío, te llegan a ti"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </Bloque>
                        )}

                        <Bloque titulo="Tus datos">
                            {usuario ? (
                                <p className="text-sm text-texto-suave">
                                    Comprando como <strong className="text-texto">{usuario.nombre}</strong> ({usuario.email})
                                </p>
                            ) : (
                                <>
                                    <p className="rounded-xl bg-fondo p-3 text-sm text-texto-suave">
                                        Estás comprando como invitado.{' '}
                                        <Link href="/cuenta/entrar?volver=/checkout" className="font-semibold text-primario hover:underline">
                                            ¿Ya tienes cuenta? Inicia sesión
                                        </Link>{' '}
                                        para usar tus direcciones guardadas y códigos de descuento.
                                    </p>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Campo id="compradorNombre" etiqueta="Tu nombre" autoComplete="name" maxLength={80} error={err('compradorNombre')} />
                                        <Campo
                                            id="compradorEmail"
                                            etiqueta="Tu correo"
                                            type="email"
                                            autoComplete="email"
                                            error={err('compradorEmail')}
                                            ayuda="Ahí te mandamos el enlace de tu pedido"
                                        />
                                    </div>
                                </>
                            )}
                            <CampoTelefono
                                id="compradorTelefono"
                                etiqueta="Tu celular"
                                defaultValue={usuario?.telefono}
                                error={err('compradorTelefono')}
                                ayuda="Para avisarte sobre tu pedido"
                            />
                            <div className="space-y-1.5">
                                <label htmlFor="notas" className="block text-sm font-medium text-texto">Notas para la florería (opcional)</label>
                                <textarea id="notas" name="notas" rows={2} maxLength={300} className={claseCampo} />
                            </div>
                        </Bloque>

                        {facturacion.activa && (
                            <Bloque titulo="¿Deseas facturar tu compra?">
                                <div className="flex flex-wrap gap-2">
                                    {[
                                        [false, 'No'],
                                        [true, 'Sí, necesito factura'],
                                    ].map(([valor, texto]) => (
                                        <button
                                            key={String(valor)}
                                            type="button"
                                            onClick={() => setQuiereFactura(valor as boolean)}
                                            aria-pressed={quiereFactura === valor}
                                            className={`rounded-full border px-4 py-2 text-sm transition-colors ${quiereFactura === valor ? 'border-primario bg-primario text-sobre-primario' : 'border-borde text-texto hover:border-primario/50'
                                                }`}
                                        >
                                            {texto as string}
                                        </button>
                                    ))}
                                </div>
                                {quiereFactura && <input type="hidden" name="requiereFactura" value="on" />}

                                {quiereFactura && (
                                    <div className="space-y-4">
                                        {datosFiscales.length > 0 && (
                                            <div className="space-y-2">
                                                <p className="text-sm font-medium text-texto">Tus datos de facturación</p>
                                                <div className="flex flex-wrap gap-2">
                                                    {datosFiscales.map((d) => (
                                                        <button
                                                            key={d.id}
                                                            type="button"
                                                            onClick={() => usarDatosFiscales(d)}
                                                            aria-pressed={fiscal?.id === d.id}
                                                            className={`rounded-xl border px-3 py-2 text-left text-xs ${fiscal?.id === d.id ? 'border-primario bg-primario-suave' : 'border-borde hover:border-primario/50'
                                                                }`}
                                                        >
                                                            <span className="block font-mono font-semibold text-texto">{d.rfc}</span>
                                                            <span className="block max-w-48 truncate text-texto-suave">{d.razonSocial}</span>
                                                        </button>
                                                    ))}
                                                    <button
                                                        type="button"
                                                        onClick={() => usarDatosFiscales(null)}
                                                        className={`rounded-xl border border-dashed px-3 py-2 text-xs ${!fiscal ? 'border-primario text-primario' : 'border-borde text-texto-suave'}`}
                                                    >
                                                        + Otros datos
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                        <input type="hidden" name="datosFiscalesId" value={fiscal?.id ?? ''} />

                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <Campo
                                                key={kf('rfc')}
                                                id="rfc"
                                                etiqueta="RFC"
                                                defaultValue={fiscal?.rfc}
                                                maxLength={13}
                                                autoCapitalize="characters"
                                                className={`${claseCampo} font-mono uppercase`}
                                                error={err('rfc')}
                                            />
                                            <Campo key={kf('cp')} id="cpFiscal" etiqueta="Código postal fiscal" inputMode="numeric" maxLength={5} defaultValue={fiscal?.cp} error={err('cpFiscal')} />
                                            <div className="sm:col-span-2">
                                                <Campo
                                                    key={kf('razon')}
                                                    id="razonSocial"
                                                    etiqueta="Nombre o razón social"
                                                    defaultValue={fiscal?.razonSocial}
                                                    ayuda="Tal como aparece en tu constancia, sin “S.A. de C.V.”"
                                                    error={err('razonSocial')}
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label htmlFor="regimen" className="block text-sm font-medium text-texto">Régimen fiscal</label>
                                                <select id="regimen" name="regimen" value={regimen} onChange={(e) => setRegimen(e.target.value)} className={claseCampo}>
                                                    <option value="">Elige…</option>
                                                    {Object.entries(REGIMENES_FISCALES).map(([clave, texto]) => (
                                                        <option key={clave} value={clave}>{clave} · {texto}</option>
                                                    ))}
                                                </select>
                                                {err('regimen') && <p className="text-xs text-red-700">{err('regimen')}</p>}
                                            </div>
                                            <div className="space-y-1.5">
                                                <label htmlFor="usoCfdi" className="block text-sm font-medium text-texto">Uso del CFDI</label>
                                                <select id="usoCfdi" name="usoCfdi" value={uso} onChange={(e) => setUso(e.target.value)} className={claseCampo}>
                                                    {Object.entries(USOS_CFDI).map(([clave, texto]) => (
                                                        <option key={clave} value={clave}>{clave} · {texto}</option>
                                                    ))}
                                                </select>
                                                {err('usoCfdi') && <p className="text-xs text-red-700">{err('usoCfdi')}</p>}
                                            </div>
                                            <div className="sm:col-span-2">
                                                <Campo
                                                    key={kf('correo')}
                                                    id="correoFactura"
                                                    etiqueta="Correo para recibir la factura"
                                                    type="email"
                                                    defaultValue={fiscal?.correo ?? usuario?.email}
                                                    error={err('correoFactura')}
                                                />
                                            </div>
                                            <div className="space-y-1.5 sm:col-span-2">
                                                <label htmlFor="constancia" className="block text-sm font-medium text-texto">
                                                    Constancia de situación fiscal (PDF){facturacion.constanciaObligatoria ? '' : ' (opcional)'}
                                                </label>
                                                <input
                                                    key={kf('constancia')}
                                                    id="constancia"
                                                    name="constancia"
                                                    type="file"
                                                    accept="application/pdf"
                                                    className="block w-full text-sm text-texto-suave file:mr-3 file:rounded-full file:border-0 file:bg-primario-suave file:px-4 file:py-2 file:text-sm file:font-semibold file:text-primario-oscuro"
                                                />
                                                {err('constancia') ? (
                                                    <p className="text-xs text-red-700">{err('constancia')}</p>
                                                ) : (
                                                    fiscal?.tieneConstancia && <p className="text-xs text-texto-suave">Ya tenemos tu constancia de la vez pasada; sube otra solo si cambió.</p>
                                                )}
                                            </div>
                                        </div>

                                        {facturacion.aviso && <p className="rounded-xl bg-fondo p-3 text-xs text-texto-suave">{facturacion.aviso}</p>}
                                    </div>
                                )}
                            </Bloque>
                        )}

                        <Bloque titulo="Método de pago">
                            {!hayMetodos ? (
                                <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                                    Por el momento no estamos recibiendo pagos en línea. Escríbenos por WhatsApp para hacer tu pedido.
                                </p>
                            ) : (
                                <>
                                    <div className="grid gap-2">
                                        {pago.mercadoPago && (
                                            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-borde p-4 has-checked:border-primario has-checked:bg-primario-suave">
                                                <input
                                                    type="radio"
                                                    name="metodoPago"
                                                    value="mercadopago"
                                                    checked={metodo === 'mercadopago'}
                                                    onChange={() => setMetodo('mercadopago')}
                                                    className="mt-0.5 accent-primario"
                                                />
                                                <span>
                                                    <span className="block text-sm font-semibold text-texto">Tarjeta o Mercado Pago</span>
                                                    <span className="block text-xs text-texto-suave">Crédito, débito o saldo de Mercado Pago. Tu pago se confirma al instante.</span>
                                                </span>
                                            </label>
                                        )}
                                        {pago.transferencia && (
                                            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-borde p-4 has-checked:border-primario has-checked:bg-primario-suave">
                                                <input
                                                    type="radio"
                                                    name="metodoPago"
                                                    value="transferencia"
                                                    checked={metodo === 'transferencia'}
                                                    onChange={() => setMetodo('transferencia')}
                                                    className="mt-0.5 accent-primario"
                                                />
                                                <span>
                                                    <span className="block text-sm font-semibold text-texto">Transferencia bancaria (SPEI)</span>
                                                    <span className="block text-xs text-texto-suave">
                                                        {pago.banco ? `Cuenta ${pago.banco}. ` : ''}Al confirmar te mostramos la CLABE; después subes tu comprobante.
                                                    </span>
                                                </span>
                                            </label>
                                        )}
                                        {pago.whatsapp && (
                                            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-borde p-4 has-checked:border-primario has-checked:bg-primario-suave">
                                                <input
                                                    type="radio"
                                                    name="metodoPago"
                                                    value="whatsapp"
                                                    checked={metodo === 'whatsapp'}
                                                    onChange={() => setMetodo('whatsapp')}
                                                    className="mt-0.5 accent-primario"
                                                />
                                                <span>
                                                    <span className="block text-sm font-semibold text-texto">Acordar pago por WhatsApp</span>
                                                    <span className="block text-xs text-texto-suave">
                                                        Al confirmar, escríbenos por WhatsApp y acordamos contigo la forma de pago.
                                                    </span>
                                                </span>
                                            </label>
                                        )}
                                    </div>

                                    <p className={`rounded-xl p-3 text-sm ${minutosParaPagar < 20 ? 'bg-red-50 text-red-800' : 'bg-fondo text-texto-suave'}`}>
                                        {metodo === 'mercadopago'
                                            ? <>Tendrás {hasta} <strong>{horaLimite}</strong> ({tiempoParaPagar}) para completar el pago.</>
                                            : metodo === 'whatsapp'
                                                ? <>Tendrás {hasta} <strong>{horaLimite}</strong> ({tiempoParaPagar}) para acordar y realizar el pago por WhatsApp.</>
                                                : <>Tendrás {hasta} <strong>{horaLimite}</strong> ({tiempoParaPagar}) para transferir y subir tu comprobante.</>}
                                        {' '}Si no se completa a tiempo, el pedido se cancela y el horario se libera.
                                        {minutosParaPagar < 20 && ' Es poco tiempo: si no alcanzas, elige un horario más tarde.'}
                                    </p>
                                    {err('metodoPago') && <p className="text-xs text-red-700">{err('metodoPago')}</p>}
                                </>
                            )}
                        </Bloque>

                        <Bloque titulo="Revisa tu pedido">
                            <div className="space-y-4 text-sm">
                                <div className="flex items-start justify-between gap-4">
                                    <div className="text-texto-suave">
                                        <p className="font-medium text-texto">Entrega</p>
                                        <p>{resumen.destinatarioNombre} · {mostrarTelefono(resumen.destinatarioTelefono)}</p>
                                        <p>{resumen.calle}, {colonia?.nombre}</p>
                                        {tipoLugar !== 'casa' && (
                                            <p>
                                                {lugar.texto}: {resumen.nombreLugar}
                                                {resumen.detalleLugar && ` · ${resumen.detalleLugar}`}
                                                {relacion && lugar.relaciones && ` · ${lugar.relaciones[relacion]}`}
                                            </p>
                                        )}
                                        {c.dia && c.bloqueElegido && (
                                            <p className="first-letter:uppercase">{fechaLarga(c.dia.fecha)}, {c.bloqueElegido.inicio} a {c.bloqueElegido.fin}</p>
                                        )}
                                    </div>
                                    <button type="button" onClick={() => irA(1)} className="shrink-0 font-medium text-primario hover:underline">Editar</button>
                                </div>
                                <div className="flex items-start justify-between gap-4 border-t border-borde pt-4">
                                    <div className="text-texto-suave">
                                        <p className="font-medium text-texto">Dedicatoria</p>
                                        <p>{enBlanco ? 'Tarjeta en blanco' : mensajeTarjeta || 'Sin mensaje'}</p>
                                    </div>
                                    <button type="button" onClick={() => irA(2)} className="shrink-0 font-medium text-primario hover:underline">Editar</button>
                                </div>
                                {quiereFactura && (
                                    <div className="flex items-start justify-between gap-4 border-t border-borde pt-4">
                                        <div className="text-texto-suave">
                                            <p className="font-medium text-texto">Factura</p>
                                            <p>Se emitirá con los datos fiscales que capturaste arriba.</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </Bloque>
                        {invitado && paso === 3 && (
                            <div className="rounded-tarjeta border border-borde bg-superficie p-4 sm:p-6">
                                {turnstileSiteKey ? (
                                    <Turnstile siteKey={turnstileSiteKey} reinicio={reinicioTurnstile} error={err('turnstile')} />
                                ) : (
                                    <p className="text-sm text-red-700">
                                        Por el momento no podemos recibir pedidos sin cuenta.{' '}
                                        <Link href="/cuenta/entrar?volver=/checkout" className="font-semibold underline">Inicia sesión</Link> para continuar.
                                    </p>
                                )}
                            </div>
                        )}
                        {legales.length > 0 && (
                            <div className="rounded-tarjeta border border-borde bg-superficie p-4 sm:p-6">
                                <CasillaLegales legales={legales} error={err('aceptaLegales')} />
                            </div>
                        )}
                    </div>

                    {/* Navegación */}
                    <div className="flex items-center justify-between gap-4 pt-2">
                        {paso === 1 ? (
                            <Link href="/carrito" className="text-sm font-semibold text-primario hover:underline">Volver al carrito</Link>
                        ) : (
                            <button type="button" onClick={() => irA((paso - 1) as Paso)} className="text-sm font-semibold text-primario hover:underline">
                                Volver a {paso === 2 ? 'entrega' : 'dedicatoria'}
                            </button>
                        )}
                        <button
                            type="submit"
                            disabled={enviando || (paso === 3 && (!hayMetodos || (invitado && !turnstileSiteKey)))}
                            className="rounded-full bg-primario px-6 py-3 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-60"
                        >
                            {paso === 1
                                ? 'Continuar a dedicatoria'
                                : paso === 2
                                    ? 'Continuar'
                                    : enviando
                                        ? 'Registrando pedido…'
                                        : paraCliente
                                            ? 'Crear pedido y obtener enlace'
                                            : metodo === 'mercadopago'
                                                ? 'Continuar al pago'
                                                : 'Confirmar pedido'}
                        </button>
                    </div>
                </div>

                {/* Resumen */}
                <aside className="h-fit space-y-4 rounded-tarjeta border border-borde bg-superficie p-5 lg:sticky lg:top-24">
                    <h2 className="text-lg font-semibold text-texto">Resumen del pedido</h2>
                    <ul className="space-y-2 text-sm">
                        {c.lineas.map((l) => (
                            <li key={`${l.productoId}-${l.diseno ?? ''}`} className="flex justify-between gap-3">
                                <span className="text-texto-suave">
                                    {l.nombre} × {l.cantidad}
                                    {l.disenoNombre && <span className="block text-xs">Diseño: {l.disenoNombre}</span>}
                                </span>
                                <span className="shrink-0 text-texto">{formatearPrecio(l.subtotal)}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="space-y-2 border-t border-borde pt-3">
                        <input type="hidden" name="codigo" value={estado.codigo ?? ''} />
                        {estado.codigo && c.codigo?.valido ? (
                            <div className="flex items-center justify-between gap-3 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">
                                <span>
                                    Código <strong className="font-mono">{c.codigo.texto}</strong> aplicado
                                </span>
                                <button type="button" onClick={quitarCodigo} className="text-xs font-medium underline">Quitar</button>
                            </div>
                        ) : invitado ? (
                            <div className="space-y-1 text-sm">
                                <p className="font-medium text-texto">¿Tienes un código?</p>
                                <p className="text-xs text-texto-suave">
                                    <Link href="/cuenta/entrar?volver=/checkout" className="font-semibold text-primario hover:underline">Inicia sesión o crea tu cuenta</Link>{' '}
                                    para usar códigos de descuento.
                                </p>
                                {estado.codigo && (
                                    <p className="text-xs text-red-700">
                                        {MENSAJE_CODIGO_INVITADO}.{' '}
                                        <button type="button" onClick={quitarCodigo} className="underline">Quitar código</button>
                                    </p>
                                )}
                            </div>
                        ) : (
                            <>
                                <label htmlFor="textoCodigo" className="block text-sm font-medium text-texto">¿Tienes un código?</label>
                                <div className="flex gap-2">
                                    <input
                                        id="textoCodigo"
                                        value={textoCodigo}
                                        onChange={(e) => setTextoCodigo(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault() // que Enter aplique el código y no envíe el pedido
                                                aplicarCodigo()
                                            }
                                        }}
                                        placeholder="CÓDIGO"
                                        maxLength={30}
                                        autoCapitalize="characters"
                                        className={`${claseCampo} font-mono uppercase`}
                                    />
                                    <button
                                        type="button"
                                        onClick={aplicarCodigo}
                                        className="shrink-0 rounded-full border border-borde px-4 text-sm font-semibold text-texto hover:border-primario"
                                    >
                                        Aplicar
                                    </button>
                                </div>
                                {estado.codigo && c.codigo && !c.codigo.valido && (
                                    <p className="text-xs text-red-700">
                                        {c.codigo.mensaje}{' '}
                                        <button type="button" onClick={quitarCodigo} className="underline">Quitar</button>
                                    </p>
                                )}
                                {err('codigo') && <p className="text-xs text-red-700">{err('codigo')}</p>}
                            </>
                        )}
                    </div>
                    {conPuntos && (
                        <div className="space-y-2 border-t border-borde pt-3 text-sm">
                            <input type="hidden" name="puntosUsar" value={puntosUsados} />
                            <p className="font-medium text-texto">
                                Tus puntos: <span className="tabular-nums">{puntos.saldo}</span>
                                <span className="font-normal text-texto-suave"> (${puntos.saldo})</span>
                            </p>
                            {maxPuntos > 0 ? (
                                <>
                                    <label className="flex cursor-pointer items-center gap-2">
                                        <input
                                            type="checkbox"
                                            checked={usarPuntos}
                                            onChange={(e) => setUsarPuntos(e.target.checked)}
                                            className="h-4 w-4 accent-primario"
                                        />
                                        <span className="text-texto">Usar mis puntos en este pedido</span>
                                    </label>
                                    {usarPuntos && (
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="number"
                                                min={1}
                                                max={maxPuntos}
                                                value={puntosUsados}
                                                onChange={(e) => setCantidadPuntos(Math.floor(Number(e.target.value)) || 1)}
                                                className={`${claseCampo.replace('w-full', '')} w-24 shrink-0 tabular-nums`}
                                                aria-label="Puntos a usar"
                                            />
                                            <span className="text-xs text-texto-suave">de {maxPuntos} que puedes usar aquí</span>
                                        </div>
                                    )}
                                    <p className="text-xs text-texto-suave">Puedes pagar con puntos hasta el {puntos.reglas.usoMaxPorcentaje}% del pedido.</p>
                                </>
                            ) : puntos.saldo < puntos.reglas.minimo ? (
                                <p className="text-xs text-texto-suave">
                                    {puntos.saldo > 0 ? `Te faltan ${puntos.reglas.minimo - puntos.saldo} puntos para poder usarlos.` : `Puedes usar tus puntos desde que juntes ${puntos.reglas.minimo}.`}
                                </p>
                            ) : null}
                            {err('puntosUsar') && <p className="text-xs text-red-700">{err('puntosUsar')}</p>}
                            {puntosGanados > 0 && (
                                <p className="rounded-lg bg-green-50 px-3 py-2 text-xs text-green-800">
                                    Con este pedido ganarás <strong>{puntosGanados} puntos</strong> al entregarse.
                                </p>
                            )}
                        </div>
                    )}
                    {cashbackActivo && invitado && (
                        <p className="border-t border-borde pt-3 text-xs text-texto-suave">
                            <Link href="/cuenta/registro?volver=/checkout" className="font-semibold text-primario hover:underline">Crea tu cuenta</Link> y gana puntos con cada compra.
                        </p>
                    )}
                    <div className="space-y-1.5 border-t border-borde pt-3 text-sm">
                        <div className="flex justify-between text-texto-suave"><span>Subtotal</span><span>{formatearPrecio(c.total)}</span></div>
                        <div className="flex justify-between text-texto-suave">
                            <span>Envío{colonia?.conCobertura ? ` · ${colonia.nombre}` : ''}</span>
                            <span>{colonia?.conCobertura ? (envio ? formatearPrecio(envio) : 'Gratis') : '—'}</span>
                        </div>
                        {descuento > 0 && (
                            <div className="flex justify-between text-green-700">
                                <span>Descuento ({c.codigo?.texto})</span>
                                <span>−{formatearPrecio(descuento)}</span>
                            </div>
                        )}
                        {puntosUsados > 0 && (
                            <div className="flex justify-between text-green-700">
                                <span>Puntos ({puntosUsados})</span>
                                <span>−{formatearPrecio(puntosUsados * 100)}</span>
                            </div>
                        )}
                        {c.temporada && <p className="text-xs text-acento">Precios de temporada: {c.temporada}</p>}
                        <div className="flex justify-between border-t border-borde pt-3 text-xl font-semibold text-texto">
                            <span>Total</span>
                            <span>{formatearPrecio(total)}</span>
                        </div>
                    </div>
                </aside>
            </form>
        </div>
    )
}