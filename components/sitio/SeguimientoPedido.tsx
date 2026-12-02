type Props = {
  estadoTrabajo: string
  estadoPago: string
  entregadoEn: Date | null
}

const PASOS = [
  { clave: 'pendiente', texto: 'Recibido' },
  { clave: 'proceso', texto: 'En preparación' },
  { clave: 'en_ruta', texto: 'En camino' },
  { clave: 'entregado', texto: 'Entregado' },
] as const

const formatoHora = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' })

export function SeguimientoPedido({ estadoTrabajo, estadoPago, entregadoEn }: Props) {
  // Cancelado o con el pago no confirmado: no tiene sentido mostrar el avance
  if (estadoTrabajo === 'cancelado') {
    return <p className="rounded-tarjeta bg-gray-500 p-3 text-center text-sm font-semibold text-white">Pedido cancelado</p>
  }
  if (estadoPago !== 'pagado') return null

  const reprogramar = estadoTrabajo === 'reprogramacion'
  // Si hay que reprogramar, el avance se queda en "En camino" (fue el último paso)
  const actual = reprogramar ? 2 : Math.max(0, PASOS.findIndex((p) => p.clave === estadoTrabajo))

  return (
    <div className="rounded-tarjeta border border-borde bg-superficie p-4 sm:p-5">
      <ol className="flex items-start">
        {PASOS.map((paso, i) => {
          const hecho = i < actual || (i === actual && estadoTrabajo === 'entregado')
          const enCurso = i === actual && estadoTrabajo !== 'entregado'
          const fallo = reprogramar && i === actual

          return (
            <li key={paso.clave} className="relative flex flex-1 flex-col items-center text-center">
              {/* Línea hacia el siguiente paso */}
              {i < PASOS.length - 1 && (
                <span
                  aria-hidden
                  className={`absolute top-4 left-1/2 h-1 w-full ${i < actual ? 'bg-green-600' : 'bg-borde'}`}
                />
              )}
              <span
                className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${
                  fallo
                    ? 'bg-red-600 text-white'
                    : hecho
                      ? 'bg-green-600 text-white'
                      : enCurso
                        ? 'bg-primario text-sobre-primario ring-4 ring-primario/20'
                        : 'bg-borde text-texto-suave'
                }`}
              >
                {fallo ? '!' : hecho ? '✓' : i + 1}
              </span>
              <span
                className={`mt-2 px-1 text-xs leading-tight sm:text-sm ${
                  fallo ? 'font-semibold text-red-700' : enCurso || hecho ? 'font-semibold text-texto' : 'text-texto-suave'
                }`}
              >
                {fallo ? 'Por reprogramar' : paso.texto}
              </span>
            </li>
          )
        })}
      </ol>

      {estadoTrabajo === 'entregado' && entregadoEn && (
        <p className="mt-3 text-center text-sm text-green-700">Entregado el {formatoHora.format(entregadoEn)}</p>
      )}
    </div>
  )
}