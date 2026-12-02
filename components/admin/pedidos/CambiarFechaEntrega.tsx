'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { franjasParaFecha, reprogramarDesdePanel } from '@/server/acciones/pedidos/pedidos-admin'

type Franja = { clave: string; inicio: string; fin: string; disponible: boolean; motivo: string | null; ocupados: number; capacidad: number; pasada: boolean }

export function CambiarFechaEntrega({ pedidoId, hoy, resaltar }: { pedidoId: number; hoy: string; resaltar: boolean }) {
    const router = useRouter()
    const [abierto, setAbierto] = useState(resaltar)
    const [fecha, setFecha] = useState('')
    const [franjas, setFranjas] = useState<Franja[] | null>(null)
    const [motivoDia, setMotivoDia] = useState<string | null>(null)
    const [franja, setFranja] = useState<string | null>(null)
    const [forzar, setForzar] = useState(false)
    const [nota, setNota] = useState('')
    const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
    const [cargando, iniciar] = useTransition()

    function elegirFecha(valor: string) {
        setFecha(valor)
        setFranja(null)
        setFranjas(null)
        setMensaje(null)
        if (!valor) return
        iniciar(async () => {
            const r = await franjasParaFecha(valor)
            if (!r.ok) {
                setMensaje({ ok: false, texto: r.mensaje })
                return
            }
            setFranjas(r.franjas)
            setMotivoDia(r.motivo)
        })
    }

    function guardar() {
        if (!fecha || !franja) return
        iniciar(async () => {
            const r = await reprogramarDesdePanel(pedidoId, fecha, franja, forzar, nota)
            setMensaje({ ok: r.ok, texto: r.mensaje })
            if (r.ok) {
                setAbierto(false)
                router.refresh()
            }
        })
    }

    if (!abierto) {
        return (
            <button type="button" onClick={() => setAbierto(true)} className="rounded-full border border-borde px-3 py-1.5 text-xs font-semibold text-texto hover:border-primario">
                Cambiar fecha de entrega
            </button>
        )
    }

    const elegida = franjas?.find((f) => f.clave === franja)

    return (
        <div className={`space-y-3 rounded-xl border-2 p-4 ${resaltar ? 'border-red-300 bg-red-50' : 'border-borde bg-fondo'}`}>
            <p className="text-sm font-semibold text-texto">{resaltar ? 'Reprogramar la entrega' : 'Cambiar fecha de entrega'}</p>

            <input
                type="date"
                value={fecha}
                min={hoy}
                onChange={(e) => elegirFecha(e.target.value)}
                className="w-full rounded-xl border border-borde bg-superficie px-3 py-2 text-base text-texto sm:text-sm"
            />

            {cargando && !franjas && <p className="text-xs text-texto-suave">Revisando franjas…</p>}
            {motivoDia && <p className="text-xs font-medium text-amber-800">Ese día: {motivoDia}</p>}

            {franjas && (
                <div className="flex flex-wrap gap-2">
                    {franjas.map((f) => (
                        <button
                            key={f.clave}
                            type="button"
                            disabled={f.pasada}
                            onClick={() => { setFranja(f.clave); setForzar(false) }}
                            aria-pressed={franja === f.clave}
                            title={f.pasada ? 'Esta franja ya terminó' : (f.motivo ?? undefined)}
                            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${f.pasada
                                    ? 'cursor-not-allowed border-transparent bg-fondo text-texto-suave line-through'
                                    : franja === f.clave
                                        ? 'border-primario bg-primario text-sobre-primario'
                                        : f.disponible
                                            ? 'border-borde bg-superficie text-texto'
                                            : 'border-red-200 bg-red-50 text-red-800'
                                }`}
                        >
                            {f.inicio}–{f.fin} · {f.pasada ? 'ya pasó' : `${f.ocupados}/${f.capacidad}`}
                        </button>
                    ))}
                </div>
            )}

            {elegida && !elegida.disponible && (
                <label className="flex items-start gap-2 text-xs text-red-800">
                    <input type="checkbox" checked={forzar} onChange={(e) => setForzar(e.target.checked)} className="mt-0.5 h-4 w-4 accent-red-600" />
                    Agendar aunque esté lleno o cerrado ({elegida.motivo ?? 'sin lugar'})
                </label>
            )}

            <input
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                maxLength={200}
                placeholder="Nota (opcional): ej. el cliente llamó para cambiar"
                className="w-full rounded-xl border border-borde bg-superficie px-3 py-2 text-base text-texto sm:text-sm"
            />

            {mensaje && <p className={`text-xs font-semibold ${mensaje.ok ? 'text-green-700' : 'text-red-700'}`}>{mensaje.texto}</p>}

            <div className="flex items-center gap-3">
                <button
                    type="button"
                    onClick={guardar}
                    disabled={!franja || cargando || (elegida && !elegida.disponible && !forzar)}
                    className="rounded-full bg-primario px-4 py-2 text-xs font-semibold text-sobre-primario hover:bg-primario-oscuro disabled:opacity-50"
                >
                    {cargando ? 'Guardando…' : 'Guardar y avisar al cliente'}
                </button>
                {!resaltar && (
                    <button type="button" onClick={() => setAbierto(false)} className="text-xs text-texto-suave hover:text-texto">
                        Cancelar
                    </button>
                )}
            </div>
        </div>
    )
}