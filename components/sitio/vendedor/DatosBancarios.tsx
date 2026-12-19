'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { clabeValida, enmascarar, soloDigitos, tarjetaValida } from '@/lib/cuentas-bancarias'
import { guardarCuentaVendedor } from '@/server/acciones/ventas/vendedor'

type Cuenta = { titular: string; banco: string; clabe: string | null; tarjeta: string | null }

const campo = 'w-full rounded-xl border border-borde bg-white px-3 py-2.5 text-base text-texto outline-none focus:border-primario sm:text-sm'

export function DatosBancarios({ cuenta }: { cuenta: Cuenta | null }) {
  const router = useRouter()
  const [editando, setEditando] = useState(cuenta === null)
  const [clabe, setClabe] = useState(cuenta?.clabe ?? '')
  const [tarjeta, setTarjeta] = useState(cuenta?.tarjeta ?? '')
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [guardando, iniciar] = useTransition()

  // Avisos mientras escribe (el servidor vuelve a revisar todo)
  const clabeLimpia = soloDigitos(clabe)
  const tarjetaLimpia = soloDigitos(tarjeta)
  const avisoClabe = clabeLimpia.length === 18 && !clabeValida(clabeLimpia) ? 'Esta CLABE no es válida' : null
  const avisoTarjeta = tarjetaLimpia.length === 16 && !tarjetaValida(tarjetaLimpia) ? 'Este número de tarjeta no es válido' : null

  function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    setMensaje(null)
    iniciar(async () => {
      const r = await guardarCuentaVendedor(datos)
      setMensaje({ ok: r.ok, texto: r.mensaje })
      if (r.ok) {
        setEditando(false)
        router.refresh()
      }
    })
  }

  if (!editando && cuenta) {
    return (
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-tarjeta border border-borde bg-superficie p-5 text-sm">
        <div className="space-y-1">
          <p className="font-semibold text-texto">{cuenta.titular}</p>
          <p className="text-texto-suave">{cuenta.banco}</p>
          {cuenta.clabe && <p className="text-texto">CLABE <span className="font-mono">{enmascarar(cuenta.clabe)}</span></p>}
          {cuenta.tarjeta && <p className="text-texto">Tarjeta <span className="font-mono">{enmascarar(cuenta.tarjeta)}</span></p>}
          {mensaje?.ok && <p className="text-xs text-green-700">{mensaje.texto}</p>}
        </div>
        <button
          type="button"
          onClick={() => {
            setMensaje(null)
            setEditando(true)
          }}
          className="rounded-full border border-borde px-4 py-2 text-sm font-semibold text-texto hover:border-primario"
        >
          Editar
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={guardar} className="space-y-3 rounded-tarjeta border border-borde bg-superficie p-5">
      <p className="text-sm text-texto-suave">
        Aquí te depositaremos tus comisiones. Puedes dar tu CLABE, tu número de tarjeta o los dos. Solo la florería ve estos datos.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="block text-sm font-medium text-texto">Titular de la cuenta</span>
          <input name="titular" defaultValue={cuenta?.titular ?? ''} required minLength={3} maxLength={100} autoComplete="name" className={campo} />
        </label>
        <label className="space-y-1">
          <span className="block text-sm font-medium text-texto">Banco</span>
          <input name="banco" defaultValue={cuenta?.banco ?? ''} required minLength={2} maxLength={60} placeholder="BBVA, Banorte, Nu…" className={campo} />
        </label>
        <label className="space-y-1">
          <span className="block text-sm font-medium text-texto">CLABE (18 dígitos)</span>
          <input
            name="clabe"
            value={clabe}
            onChange={(e) => setClabe(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            maxLength={24}
            className={`${campo} font-mono`}
          />
          {avisoClabe && <span className="block text-xs text-red-700">{avisoClabe}</span>}
        </label>
        <label className="space-y-1">
          <span className="block text-sm font-medium text-texto">Número de tarjeta (16 dígitos)</span>
          <input
            name="tarjeta"
            value={tarjeta}
            onChange={(e) => setTarjeta(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            maxLength={24}
            className={`${campo} font-mono`}
          />
          {avisoTarjeta && <span className="block text-xs text-red-700">{avisoTarjeta}</span>}
        </label>
      </div>

      {mensaje && !mensaje.ok && <p role="alert" className="text-sm text-red-700">{mensaje.texto}</p>}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={guardando || (!clabeLimpia && !tarjetaLimpia) || Boolean(avisoClabe || avisoTarjeta)}
          className="rounded-full bg-primario px-5 py-2.5 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-50"
        >
          {guardando ? 'Guardando…' : 'Guardar datos'}
        </button>
        {cuenta && (
          <button type="button" onClick={() => setEditando(false)} className="px-3 text-sm text-texto-suave hover:text-texto">
            Cancelar
          </button>
        )}
      </div>
    </form>
  )
}
