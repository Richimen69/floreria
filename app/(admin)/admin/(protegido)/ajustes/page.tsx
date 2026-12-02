import { FormAjustes } from '@/components/admin/ajustes/FormAjustes'
import { obtenerAjustes } from '@/server/consultas/sitio/ajustes'

export default async function AjustesPage() {
  const ajustes = await obtenerAjustes()
  const { pinRepartidoresHash, ...resto } = ajustes
  return <FormAjustes ajustes={{ ...resto, pinRepartidoresHash: pinRepartidoresHash ? 'configurado' : null }} />
}