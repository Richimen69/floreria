import { FormInsumo } from '@/components/admin/inventario/FormInsumo'
import { listarCategoriasInsumo } from '@/server/consultas/inventario/inventario'

export default async function NuevoInsumoPage() {
  const categorias = await listarCategoriasInsumo()
  return <FormInsumo categorias={categorias} />
}