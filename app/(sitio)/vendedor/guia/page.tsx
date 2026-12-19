import type { Metadata } from 'next'
import Link from 'next/link'
import { ESTADOS_COMISION, type EstadoComisionVendedor } from '@/lib/comisiones'

export const metadata: Metadata = { title: 'Cómo usar tu portal de vendedor', robots: { index: false } }

function Paso({ numero, titulo, children }: { numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex gap-4 rounded-tarjeta border border-borde bg-superficie p-5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primario font-semibold text-sobre-primario">{numero}</span>
      <div className="min-w-0 space-y-2 text-sm leading-relaxed text-texto">
        <h2 className="font-titulos text-lg font-semibold">{titulo}</h2>
        {children}
      </div>
    </section>
  )
}

function Boton({ children }: { children: React.ReactNode }) {
  return <span className="whitespace-nowrap rounded-full border border-borde bg-fondo px-2 py-0.5 text-xs font-semibold">{children}</span>
}

const SIGNIFICADO: Record<EstadoComisionVendedor, string> = {
  en_proceso: 'El pedido todavía no se entrega o el cliente aún no paga. Tu comisión está apartada.',
  disponible: 'El pedido ya se entregó y está pagado. Ya puedes pedir que te la paguen.',
  solicitada: 'Ya pediste tu pago. Espera tu día de pago.',
  pagada: 'La florería ya te depositó.',
  cancelada: 'El pedido se canceló y no genera comisión. Abajo del pedido verás el motivo.',
}

const ORDEN: EstadoComisionVendedor[] = ['en_proceso', 'disponible', 'solicitada', 'pagada', 'cancelada']

export default function GuiaVendedorPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 pt-8 pb-16 sm:px-6 sm:pt-10">
      <Link href="/vendedor" className="text-sm text-texto-suave hover:text-primario">
        ← Volver a mi portal
      </Link>
      <div className="space-y-2">
        <h1 className="font-titulos text-3xl font-semibold text-texto sm:text-4xl">Cómo usar tu portal</h1>
        <p className="text-texto-suave">
          Ganas una comisión por cada pedido que se haga con tu código. Así funciona, paso a paso.
        </p>
      </div>

      <Paso numero={1} titulo="Comparte tu código">
        <p>
          Tu código aparece hasta arriba de tu portal. Presiona <Boton>Copiar</Boton> y mándalo a tus clientes.
        </p>
        <p>
          Cuando un cliente compra en la página y escribe tu código al pagar, el pedido queda a tu nombre. Si tu código tiene descuento, tu cliente
          también lo recibe.
        </p>
      </Paso>

      <Paso numero={2} titulo="O haz tú el pedido por tu cliente">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Presiona <Boton>Hacer un pedido</Boton> y elige las flores como cualquier compra.
          </li>
          <li>
            Al pagar, elige <Boton>Para un cliente</Boton> y escribe el nombre, teléfono y correo de tu cliente.
          </li>
          <li>Tu código se aplica solo; no tienes que escribirlo.</li>
          <li>Al terminar te damos una liga. Mándasela por WhatsApp: ahí tu cliente paga y sigue su pedido.</li>
        </ol>
        <p className="text-texto-suave">Si el pedido es para ti, elige <Boton>Para mí</Boton>.</p>
      </Paso>

      <Paso numero={3} titulo="Sigue tus comisiones">
        <p>
          En <strong>Pedidos con tu código</strong> ves cada pedido y su comisión. Arriba están los totales: <strong>Disponible</strong>,{' '}
          <strong>Solicitado</strong>, <strong>En proceso</strong> y <strong>Pagado</strong>. Cada comisión tiene un estado:
        </p>
        <ul className="space-y-2">
          {ORDEN.map((e) => (
            <li key={e} className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
              <span className={`w-fit shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS_COMISION[e].clase}`}>
                {ESTADOS_COMISION[e].texto}
              </span>
              <span className="text-texto-suave">{SIGNIFICADO[e]}</span>
            </li>
          ))}
        </ul>
      </Paso>

      <Paso numero={4} titulo="Captura tus datos para recibir pagos">
        <p>
          En <strong>Tus datos para recibir pagos</strong> escribe el titular, el banco y tu <strong>CLABE</strong>, tu <strong>número de tarjeta</strong> o
          los dos. Solo la florería ve estos datos y puedes cambiarlos cuando quieras con <Boton>Editar</Boton>.
        </p>
        <p className="text-texto-suave">Sin estos datos no se puede solicitar el pago.</p>
      </Paso>

      <Paso numero={5} titulo="Solicita tu pago">
        <p>
          Cuando tengas comisiones <strong>Disponibles</strong>, presiona <Boton>Solicitar pago</Boton>.
        </p>
        <div className="rounded-xl bg-fondo p-3">
          <p className="font-semibold">Días de pago</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Si solicitas del 1 al 15, te pagamos el <strong>día 15</strong>.</li>
            <li>Si solicitas del 16 en adelante, te pagamos el <strong>último día del mes</strong>.</li>
          </ul>
        </div>
        <p>
          Puedes juntar varias comisiones antes de solicitar. Y si vuelves a solicitar antes de que te paguen, se suma a tu solicitud: recibes todo en un
          solo depósito.
        </p>
      </Paso>

      <Paso numero={6} titulo="Revisa tu pago">
        <p>
          En <strong>Tus pagos</strong> verás cada solicitud. Cuando la florería te deposite, cambia a <strong>Pagado</strong> con la fecha y la forma de
          pago. Si se adjuntó el comprobante, presiona <Boton>Ver comprobante</Boton>.
        </p>
      </Paso>

      <Paso numero={7} titulo="Si un pedido se cancela">
        <p>
          Un pedido cancelado no genera comisión. Lo verás como <strong>Cancelado</strong>, con el motivo debajo; por ejemplo, que el cliente no completó el
          pago a tiempo.
        </p>
      </Paso>

      <div className="rounded-tarjeta border-2 border-dashed border-borde p-5 text-center text-sm text-texto-suave">
        ¿Tienes dudas? Escríbenos por WhatsApp con el botón verde de la página.
        <div className="mt-3">
          <Link href="/vendedor" className="inline-block rounded-full bg-primario px-5 py-2.5 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro">
            Ir a mi portal
          </Link>
        </div>
      </div>
    </div>
  )
}
