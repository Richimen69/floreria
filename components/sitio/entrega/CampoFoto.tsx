'use client'

type Props = {
  vista: string | null
  titulo: string
  onElegir: (e: React.ChangeEvent<HTMLInputElement>) => void
}

// Foto de la entrega: se puede tomar con la cámara o elegir de la galería
export function CampoFoto({ vista, titulo, onElegir }: Props) {
  return (
    <div className="space-y-3 rounded-xl border-2 border-dashed border-borde bg-superficie p-4 text-center">
      {vista ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={vista} alt="Foto elegida" className="mx-auto max-h-64 rounded-lg object-contain" />
      ) : (
        <p className="text-base font-semibold text-texto">{titulo}</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="cursor-pointer rounded-full bg-texto px-3 py-2.5 text-sm font-semibold text-fondo">
          📷 {vista ? 'Tomar otra' : 'Tomar foto'}
          <input type="file" accept="image/*" capture="environment" onChange={onElegir} className="sr-only" />
        </label>
        <label className="cursor-pointer rounded-full border border-borde bg-white px-3 py-2.5 text-sm font-semibold text-texto">
          🖼 Galería
          <input type="file" accept="image/*" onChange={onElegir} className="sr-only" />
        </label>
      </div>
    </div>
  )
}
