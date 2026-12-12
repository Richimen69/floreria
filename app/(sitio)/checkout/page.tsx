import type { Metadata } from 'next'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { VistaCheckout } from '@/components/sitio/checkout/VistaCheckout'
import { obtenerSesion } from '@/lib/permisos'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'
import { validarCheckout } from '@/lib/validaciones/checkout'
import { legalesPublicadas } from '@/server/consultas/sitio/legales'
import { mercadoPagoDisponible } from '@/lib/mercadopago'
import { listarDirecciones } from '@/server/consultas/cuenta/direcciones'
import { listarDatosFiscales } from '@/server/consultas/cuenta/facturacion'
import { codigoDeVendedor } from '@/server/consultas/ventas/vendedor'

export const metadata: Metadata = { title: 'Finalizar pedido', robots: { index: false } }

async function Contenido() {
    const sesion = await obtenerSesion()
    if (!sesion) redirect('/cuenta/entrar?volver=/checkout')

    const [a, legales, direcciones, fiscales, codigoVendedor] = await Promise.all([
        obtenerAjustes(),
        legalesPublicadas(),
        listarDirecciones(sesion.user.id),
        listarDatosFiscales(sesion.user.id),
        codigoDeVendedor(sesion.user.id),
    ])

    return (
        <VistaCheckout
            vendedor={codigoVendedor?.activo ? { codigo: codigoVendedor.codigo } : null}
            whatsapp={a.whatsapp}
            usuario={{ nombre: sesion.user.name, email: sesion.user.email, telefono: sesion.user.telefono ?? '' }}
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