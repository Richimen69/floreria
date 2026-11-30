import { eq } from 'drizzle-orm'
import { db } from '@/db'
import { pedidos } from '@/db/schema'
import { urlDescargaPrivada } from '@/lib/r2'

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response('No encontrado', { status: 404 })

  const tipo = new URL(request.url).searchParams.get('tipo')
  const [p] = await db
    .select({ folio: pedidos.folio, estado: pedidos.facturaEstado, pdf: pedidos.facturaPdfKey, xml: pedidos.facturaXmlKey })
    .from(pedidos)
    .where(eq(pedidos.token, token))
    .limit(1)

  if (!p || p.estado !== 'emitida') return new Response('Factura no disponible', { status: 404 })
  const clave = tipo === 'xml' ? p.xml : p.pdf
  if (!clave) return new Response('Factura no disponible', { status: 404 })

  return Response.redirect(await urlDescargaPrivada(clave, `factura-${p.folio}.${tipo === 'xml' ? 'xml' : 'pdf'}`), 302)
}