'use client'

import { startTransition, useActionState, useState } from 'react'
import { Campo, Seccion } from '@/components/admin/comun/Formulario'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { Boton } from '@/components/ui/Boton'
import type { CodigoDescuento } from '@/db/schema'
import { centavosATexto } from '@/lib/utils'
import { eliminarCodigo, guardarCodigo } from '@/server/acciones/ventas/codigos'
import type { EstadoFormulario } from '@/lib/validaciones/ajustes'

const estadoInicial: EstadoFormulario = { ok: false, mensaje: '' }

function Casilla({ nombre, titulo, descripcion, marcado }: { nombre: string; titulo: string; descripcion: string; marcado: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-borde p-4 hover:border-primario/40">
      <input type="checkbox" name={nombre} defaultChecked={marcado} className="mt-0.5 h-4 w-4 accent-primario" />
      <span>
        <span className="block text-sm font-medium text-texto">{titulo}</span>
        <span className="block text-xs text-texto-suave">{descripcion}</span>
      </span>
    </label>
  )
}

function Opciones({ nombre, valor, onCambio, opciones }: {
  nombre: string
  valor: string
  onCambio: (v: string) => void
  opciones: [string, string][]
}) {
  return (
    <div className="flex flex-wrap gap-2 md:col-span-2">
      {opciones.map(([v, texto]) => (
        <label key={v} className="cursor-pointer rounded-full border border-borde px-4 py-2 text-sm text-texto has-checked:border-primario has-checked:bg-primario-suave has-checked:font-semibold has-checked:text-primario-oscuro">
          <input type="radio" name={nombre} value={v} checked={valor === v} onChange={() => onCambio(v)} className="sr-only" />
          {texto}
        </label>
      ))}
    </div>
  )
}

// Para mostrar el valor guardado en el formulario: % tal cual, monto en pesos
const valorTexto = (tipo: string, valor: number) => (tipo === 'porcentaje' ? String(valor) : tipo === 'monto' ? centavosATexto(valor) : '')

export function FormCodigo({ codigo }: { codigo?: CodigoDescuento & { vendedorCorreo?: string | null } }) {
  const [estado, accion, guardando] = useActionState(guardarCodigo.bind(null, codigo?.id ?? null), estadoInicial)
  const [tipoDescuento, setTipoDescuento] = useState(codigo?.tipoDescuento ?? 'porcentaje')
  const [tipoComision, setTipoComision] = useState(codigo?.tipoComision ?? 'ninguna')
  const err = (campo: string) => estado.errores?.[campo]?.[0]

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const datos = new FormData(e.currentTarget)
    startTransition(() => accion(datos))
  }

  async function eliminar() {
    if (!codigo) return
    if (!confirm(`¿Eliminar el código ${codigo.codigo}? Si ya se usó, solo se desactivará para conservar su historial.`)) return
    await eliminarCodigo(codigo.id)
  }

  return (
    <form onSubmit={enviar}>
      <EncabezadoPagina
        titulo={codigo ? codigo.codigo : 'Nuevo código'}
        volver={{ href: '/admin/codigos', texto: 'Códigos' }}
        descripcion={estado.mensaje && !estado.ok ? <span className="text-red-700">{estado.mensaje}</span> : undefined}
        acciones={
          <>
            {codigo && <Boton type="button" variante="peligro" onClick={eliminar}>Eliminar</Boton>}
            <Boton type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</Boton>
          </>
        }
      />

      <div className="max-w-4xl space-y-6">
        <Seccion titulo="Código" descripcion="Lo que el cliente escribe al comprar.">
          <Campo nombre="codigo" etiqueta="Código" valor={codigo?.codigo ?? ''} error={err('codigo')} placeholder="Ej. CARLOS-PRINCESS" ayuda="Letras, números y guiones, sin espacios" />
          <Campo nombre="descripcion" etiqueta="Nota interna (opcional)" valor={codigo?.descripcion ?? ''} error={err('descripcion')} />
          <Casilla nombre="activo" titulo="Activo" descripcion="Desmárcalo para que deje de funcionar sin borrarlo" marcado={codigo?.activo ?? true} />
        </Seccion>

        <Seccion titulo="Descuento para el cliente">
          <Opciones
            nombre="tipoDescuento"
            valor={tipoDescuento}
            onCambio={setTipoDescuento}
            opciones={[['ninguno', 'Sin descuento'], ['porcentaje', 'Porcentaje'], ['monto', 'Monto fijo']]}
          />
          {err('tipoDescuento') && <p className="text-xs text-red-700 md:col-span-2">{err('tipoDescuento')}</p>}
          {tipoDescuento !== 'ninguno' && (
            <>
              <Campo
                key={tipoDescuento}
                nombre="valorDescuento"
                etiqueta={tipoDescuento === 'porcentaje' ? 'Porcentaje de descuento' : 'Descuento en pesos'}
                valor={codigo?.tipoDescuento === tipoDescuento ? valorTexto(tipoDescuento, codigo.valorDescuento) : ''}
                error={err('valorDescuento')}
                placeholder={tipoDescuento === 'porcentaje' ? '10' : '100.00'}
                ayuda="Se aplica solo a los productos, no al envío"
              />
              <Campo nombre="montoMinimo" etiqueta="Compra mínima (opcional)" valor={centavosATexto(codigo?.montoMinimoCentavos ?? null)} error={err('montoMinimo')} placeholder="500.00" ayuda="En productos, sin contar el envío" />
            </>
          )}
        </Seccion>

        <Seccion titulo="Comisión" descripcion="Para bellboys, concierges o quien recomiende la compra.">
          <Opciones
            nombre="tipoComision"
            valor={tipoComision}
            onCambio={setTipoComision}
            opciones={[['ninguna', 'Sin comisión'], ['porcentaje', 'Porcentaje'], ['monto', 'Monto fijo por pedido']]}
          />
          {tipoComision !== 'ninguna' && (
            <>
              <Campo
                key={tipoComision}
                nombre="valorComision"
                etiqueta={tipoComision === 'porcentaje' ? 'Porcentaje de comisión' : 'Comisión en pesos por pedido'}
                valor={codigo?.tipoComision === tipoComision ? valorTexto(tipoComision, codigo.valorComision) : ''}
                error={err('valorComision')}
                placeholder={tipoComision === 'porcentaje' ? '10' : '100.00'}
                ayuda="Sobre lo que pagó el cliente por los productos, ya con el descuento"
              />
              <div />
              <Campo nombre="referenteNombre" etiqueta="Nombre de quien recibe la comisión" valor={codigo?.referenteNombre ?? ''} error={err('referenteNombre')} />
              <Campo nombre="referenteLugar" etiqueta="Hotel o lugar (opcional)" valor={codigo?.referenteLugar ?? ''} error={err('referenteLugar')} />
              <Campo nombre="referenteTelefono" etiqueta="Teléfono (opcional)" valor={codigo?.referenteTelefono ?? ''} error={err('referenteTelefono')} />
              <Campo
                nombre="vendedorCorreo"
                etiqueta="Correo de su cuenta en el sitio (opcional)"
                tipo="email"
                valor={codigo?.vendedorCorreo ?? ''}
                error={err('vendedorCorreo')}
                ayuda="Le da acceso al Portal de vendedor para ver sus comisiones y solicitar su pago. Primero debe registrarse en el sitio. Déjalo vacío para quitarle el acceso"
                ancho
              />
            </>
          )}
        </Seccion>

        <Seccion titulo="Condiciones" descripcion="Todas son opcionales.">
          <Campo nombre="desde" etiqueta="Válido desde" tipo="date" valor={codigo?.desde ?? ''} error={err('desde')} />
          <Campo nombre="hasta" etiqueta="Válido hasta" tipo="date" valor={codigo?.hasta ?? ''} error={err('hasta')} />
          <Campo nombre="usosMaximos" etiqueta="Usos máximos en total" tipo="number" valor={codigo?.usosMaximos != null ? String(codigo.usosMaximos) : ''} error={err('usosMaximos')} ayuda="Vacío = sin límite" />
          <div />
          <Casilla nombre="unoPorCliente" titulo="Un uso por cliente" descripcion="Cada cuenta puede usarlo una sola vez" marcado={codigo?.unoPorCliente ?? false} />
          <Casilla nombre="aplicaEnTemporada" titulo="Aplica en temporadas" descripcion="Desmárcalo para que no funcione en fechas de temporada (14 de feb, 10 de mayo…)" marcado={codigo?.aplicaEnTemporada ?? true} />
        </Seccion>
      </div>
    </form>
  )
}