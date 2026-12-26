'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'

export function FormLogin() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [verPassword, setVerPassword] = useState(false)

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setCargando(true)

    const datos = new FormData(e.currentTarget)
    const email = String(datos.get('email') ?? '').trim()
    const password = String(datos.get('password') ?? '')

    try {
      const { data, error } = await authClient.signIn.email({ email, password })

      if (error) {
        setError('Correo o contraseña incorrectos')
        setCargando(false)
        return
      }

      if (data?.user.role !== 'admin') {
        await authClient.signOut()
        setError('Esta cuenta no tiene acceso al panel')
        setCargando(false)
        return
      }

      router.replace('/admin')
      router.refresh()
    } catch {
      setError('No se pudo conectar con el servidor. Intenta de nuevo.')
      setCargando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="email" className="block text-sm font-medium text-texto">
          Correo electrónico
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          disabled={cargando}
          autoComplete="email"
          placeholder="admin@ejemplo.com"
          aria-invalid={Boolean(error)}
          onChange={() => error && setError(null)}
          className="w-full rounded-lg border border-borde bg-fondo px-3 py-2 text-sm text-texto outline-none transition placeholder:text-texto-suave/60 focus:border-primario focus:ring-2 focus:ring-primario/20 disabled:opacity-60"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-sm font-medium text-texto">
          Contraseña
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={verPassword ? 'text' : 'password'}
            required
            disabled={cargando}
            autoComplete="current-password"
            placeholder="••••••••"
            aria-invalid={Boolean(error)}
            onChange={() => error && setError(null)}
            className="w-full rounded-lg border border-borde bg-fondo py-2 pr-10 pl-3 text-sm text-texto outline-none transition placeholder:text-texto-suave/60 focus:border-primario focus:ring-2 focus:ring-primario/20 disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setVerPassword((v) => !v)}
            disabled={cargando}
            aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-texto-suave transition-colors hover:text-texto"
          >
            {verPassword ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A10.4 10.4 0 0112 5c5 0 9.3 3.1 10.5 7-.5 1.5-1.4 2.9-2.5 4M6.5 6.5C4.4 7.9 2.9 9.8 1.5 12c1.2 3.9 5.5 7 10.5 7 1.6 0 3.1-.3 4.5-.9" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M1.5 12C2.7 8.1 7 5 12 5s9.3 3.1 10.5 7c-1.2 3.9-5.5 7-10.5 7S2.7 15.9 1.5 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={cargando}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-primario px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {cargando && (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-4 w-4 animate-spin"
            aria-hidden
          >
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
            <path fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z" className="opacity-85" />
          </svg>
        )}
        {cargando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  )
}
