import type { Metadata } from 'next'
import { Suspense } from 'react'
import { VistaCheckout } from '@/components/sitio/checkout/VistaCheckout'
import { obtenerSesion } from '@/lib/permisos'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { validarCheckout } from '@/lib/validaciones/checkout'
import { legalesPublicadas } from '@/server/consultas/sitio/legales'
import { mercadoPagoDisponible } from '@/lib/mercadopago'
import { listarDirecciones } from '@/server/consultas/cuenta/direcciones'
import { listarDatosFiscales } from '@/server/consultas/cuenta/facturacion'
import { codigoDeVendedor } from '@/server/consultas/ventas/vendedor'
import { reglasDe } from '@/lib/puntos'
import { saldoPuntos } from '@/server/puntos'

export const metadata: Metadata = { title: 'Finalizar pedido', robots: { index: false } }

async function Contenido() {
    // Sin sesión se compra como invitado (sin direcciones ni datos fiscales guardados)
    const sesion = await obtenerSesion()

    const [a, legales, direcciones, fiscales, codigoVendedor] = await Promise.all([
        obtenerAjustes(),
        legalesPublicadas(),
        sesion ? listarDirecciones(sesion.user.id) : [],
        sesion ? listarDatosFiscales(sesion.user.id) : [],
        sesion ? codigoDeVendedor(sesion.user.id) : null,
    ])
    // Cashback: solo con cuenta y si está activo
    const reglas = reglasDe(a)
    const puntos = sesion && reglas.activo ? { reglas, saldo: await saldoPuntos(sesion.user.id) } : null

    return (
        <VistaCheckout
            vendedor={codigoVendedor?.activo ? { codigo: codigoVendedor.codigo } : null}
            whatsapp={a.whatsapp}
            usuario={sesion ? { nombre: sesion.user.name, email: sesion.user.email, telefono: sesion.user.telefono ?? '' } : null}
            puntos={puntos}
            cashbackActivo={reglas.activo}
            turnstileSiteKey={sesion ? null : (process.env.TURNSTILE_SITE_KEY ?? null)}
            pago={{
                transferencia: a.transferenciaActiva,
                mercadoPago: a.mercadoPagoActivo && mercadoPagoDisponible(),
                whatsapp: a.whatsappPagoActivo && Boolean(a.whatsapp),
                banco: a.banco,
                plazoMinutos: a.plazoPagoMinutos,
                plazoWhatsappMinutos: a.plazoWhatsappHoras * 60,
            }}
            legales={legales}
            direcciones={direcciones}
            facturacion={{ activa: a.facturacionActiva, constanciaObligatoria: a.constanciaObligatoria, aviso: a.avisoFacturacion }}
            datosFiscales={fiscales}
        />
    )
}

export default function CheckoutPage() {
    return (
        <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-tarjeta bg-borde" />}>
                <Contenido />
            </Suspense>
        </div>
    )
}