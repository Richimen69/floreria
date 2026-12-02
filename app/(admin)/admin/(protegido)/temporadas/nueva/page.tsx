import { FormTemporada } from '@/components/admin/temporadas/FormTemporada'
import { listarOpcionesComplemento } from '@/server/consultas/catalogo/productos'

export default async function NuevaTemporadaPage() {
  const productos = await listarOpcionesComplemento()
  return <FormTemporada productos={productos} />
}