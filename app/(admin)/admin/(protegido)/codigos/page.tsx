import Link from 'next/link'
import { EncabezadoPagina } from '@/components/admin/comun/EncabezadoPagina'
import { formatearPrecio } from '@/lib/utils'
import { listarCodigos } from '@/server/consultas/catalogo/codigos'

const describir = (tipo: string, valor: number) =>
  tipo === 'porcentaje' ? `${valor} %` : tipo === 'monto' ? formatearPrecio(valor) : '—'

export default async function CodigosPage() {
  const codigos = await listarCodigos()

  return (
    <div>
      <EncabezadoPagina
        titulo="Códigos"
        descripcion="Descuentos para clientes y comisiones para quien recomienda."
        acciones={
          <Link href="/admin/codigos/nuevo" className="rounded-full bg-primario px-4 py-2 text-sm font-semibold text-sobre-primario hover:bg-primario-oscuro">
            Nuevo código
          </Link>
        }
      />

      {codigos.length === 0 ? (
        <p className="rounded-tarjeta border-2 border-dashed border-borde p-10 text-center text-sm text-texto-suave">Aún no hay códigos.</p>
      ) : (
        <div className="overflow-x-auto rounded-tarjeta border border-borde bg-superficie">
          <table className="w-full text-sm">
            <thead className="border-b border-borde text-left text-xs text-texto-suave">
              <tr>
                <th className="px-4 py-3 font-medium">Código</th>
                <th className="px-4 py-3 font-medium">Descuento</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Comisión</th>
                <th className="hidden px-4 py-3 font-medium md:table-cell">Para</th>
                <th className="px-4 py-3 text-right font-medium">Usos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {codigos.map(({ codigo: c, usos }) => (
                <tr key={c.id} className="hover:bg-fondo/60">
                  <td className="px-4 py-3">
                    <Link href={`/admin/codigos/${c.id}`} className="font-mono font-semibold text-texto hover:text-primario">{c.codigo}</Link>
                    {!c.activo && <span className="ml-2 rounded-full bg-fondo px-2 py-0.5 text-xs text-texto-suave">Inactivo</span>}
                  </td>
                  <td className="px-4 py-3 text-texto">{describir(c.tipoDescuento, c.valorDescuento)}</td>
                  <td className="hidden px-4 py-3 text-texto sm:table-cell">{describir(c.tipoComision, c.valorComision)}</td>
                  <td className="hidden px-4 py-3 text-texto-suave md:table-cell">
                    {c.referenteNombre ? `${c.referenteNombre}${c.referenteLugar ? ` · ${c.referenteLugar}` : ''}` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-texto">
                    {usos}{c.usosMaximos != null && <span className="text-texto-suave"> / {c.usosMaximos}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}