// Explica al cliente por qué tiene tiempo contado para pagar
type Props = {
  porCierre: boolean // el límite es el cierre del horario de entrega (y no el plazo normal)
  horario: string // "sábado, 12 de diciembre, de 16:00 a 19:00"
  bloque: string // "16:00 a 19:00"
  restante: number | null // milisegundos; null antes de hidratar
}

export function AvisoPlazo({ porCierre, horario, bloque, restante }: Props) {
  const pocos = restante !== null && restante > 0 && restante < 5 * 60_000

  return (
    <div className={`rounded-xl p-3 text-left text-sm leading-relaxed ${porCierre ? 'bg-amber-50 text-amber-950' : 'bg-fondo text-texto-suave'}`}>
      {pocos && <p className="mb-1 font-semibold text-red-700">¡Quedan pocos minutos!</p>}
      {porCierre ? (
        <p>
          ⏰ <strong>El horario que elegiste ({bloque}) está por cerrar.</strong> Necesitamos tu pago antes para alcanzar a preparar y entregar tu
          pedido. Si no se completa a tiempo, tendrás que hacer el pedido de nuevo en otro horario.
        </p>
      ) : (
        <p>
          Apartamos tu horario de entrega ({horario}) mientras completas tu pago. Si el tiempo se acaba, el pedido se cancela y el lugar se libera
          para alguien más.
        </p>
      )}
    </div>
  )
}
