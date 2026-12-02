import { PaginaLegalPublica, metadataLegal } from '@/components/sitio/legales/PaginaLegalPublica'

export const generateMetadata = () => metadataLegal('cancelaciones')

export default function CancelacionesPage() {
  return <PaginaLegalPublica slug="cancelaciones" />
}