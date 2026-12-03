type Barra = { etiqueta: string; total: number; pedidos: number }

// Barras verticales (ventas en el tiempo)
export function GraficaBarras({ datos, formato }: { datos: Barra[]; formato: (v: number) => string }) {
  const maximo = Math.max(1, ...datos.map((d) => d.total))
  const muchas = datos.length > 16

  return (
    <div className="space-y-2">
      <div className="flex h-48 items-end gap-0.5 sm:gap-1">
        {datos.map((d, i) => (
          <div key={i} className="group relative flex h-full flex-1 flex-col justify-end">
            <div
              className={`rounded-t ${d.total ? 'bg-primario group-hover:bg-primario-oscuro' : 'bg-borde'}`}
              style={{ height: `${d.total ? Math.max(3, (d.total / maximo) * 100) : 2}%` }}
            />
            {/* Detalle al pasar el cursor */}
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-texto px-2 py-1 text-xs text-fondo group-hover:block">
              {d.etiqueta}: {formato(d.total)} · {d.pedidos} ped.
            </span>
          </div>
        ))}
      </div>
      <div className="flex gap-0.5 sm:gap-1">
        {datos.map((d, i) => (
          <span key={i} className="flex-1 text-center text-[10px] text-texto-suave">
            {/* Con muchos días, solo se muestra una etiqueta de cada cinco */}
            {!muchas || i % 5 === 0 || i === datos.length - 1 ? d.etiqueta : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

// Barras horizontales (rankings)
export function Ranking({ datos, sufijo, vacio }: { datos: { etiqueta: string; valor: number; detalle?: string }[]; sufijo?: string; vacio: string }) {
  if (datos.length === 0) return <p className="py-6 text-center text-sm text-texto-suave">{vacio}</p>
  const maximo = Math.max(1, ...datos.map((d) => d.valor))

  return (
    <ul className="space-y-3">
      {datos.map((d, i) => (
        <li key={i} className="space-y-1">
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate text-texto">{d.etiqueta}</span>
            <span className="shrink-0 font-semibold tabular-nums text-texto">
              {d.valor}{sufijo ? ` ${sufijo}` : ''}
              {d.detalle && <span className="ml-2 font-normal text-texto-suave">{d.detalle}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-fondo">
            <div className="h-full rounded-full bg-acento" style={{ width: `${(d.valor / maximo) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function Tarjeta({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-tarjeta border border-borde bg-superficie p-4 sm:p-5">
      <h3 className="font-semibold text-texto">{titulo}</h3>
      {descripcion && <p className="mb-4 text-xs text-texto-suave">{descripcion}</p>}
      {children}
    </section>
  )
}