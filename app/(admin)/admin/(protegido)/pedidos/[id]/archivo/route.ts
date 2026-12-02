import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { pedidos } from '@/db/schema'
import { requireAdmin } from '@/lib/permisos'
import { urlDescargaPrivada } from '@/lib/r2'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin() // las rutas no pasan por el layout del panel

  const { id } = await params
  const tipo = new URL(request.url).searchParams.get('tipo')
  const [p] = await db
    .select({
      folio: pedidos.folio,
      constancia: pedidos.facturaConstanciaKey,
      pdf: pedidos.facturaPdfKey,
      xml: pedidos.facturaXmlKey,
      fotoEntrega: pedidos.entregaFotoKey,
      fotoNoEntrega: pedidos.noEntregaFotoKey,
    })
    .from(pedidos)
    .where(eq(pedidos.id, Number(id)))
    .limit(1)

  const archivos = {
    constancia: p?.constancia ? { clave: p.constancia, nombre: `constancia-${p.folio}.pdf` } : null,
    pdf: p?.pdf ? { clave: p.pdf, nombre: `factura-${p.folio}.pdf` } : null,
    xml: p?.xml ? { clave: p.xml, nombre: `factura-${p.folio}.xml` } : null,
    entrega: p?.fotoEntrega ? { clave: p.fotoEntrega, nombre: `entrega-${p.folio}.webp` } : null,
    'no-entrega': p?.fotoNoEntrega ? { clave: p.fotoNoEntrega, nombre: `intento-${p.folio}.webp` } : null,
  }
  const archivo = archivos[tipo as keyof typeof archivos]
  if (!archivo) return new Response('Archivo no encontrado', { status: 404 })

  const ver = tipo === 'entrega' || tipo === 'no-entrega'
  return Response.redirect(await urlDescargaPrivada(archivo.clave, archivo.nombre, 300, ver), 302)
}