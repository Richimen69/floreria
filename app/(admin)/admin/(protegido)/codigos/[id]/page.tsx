import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { EsqueletoFormulario } from '@/components/admin/comun/EsqueletoFormulario'
import { FormCodigo } from '@/components/admin/codigos/FormCodigo'
import { obtenerCodigo } from '@/server/consultas/catalogo/codigos'

type Props = { params: Promise<{ id: string }> }

async function Contenido({ params }: Props) {
  const { id } = await params
  const codigo = await obtenerCodigo(Number(id))
  if (!codigo) notFound()
  return <FormCodigo codigo={codigo} />
}

export default function EditarCodigoPage({ params }: Props) {
  return (
    <Suspense fallback={<EsqueletoFormulario />}>
      <Contenido params={params} />
    </Suspense>
  )
}