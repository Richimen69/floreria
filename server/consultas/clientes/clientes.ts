import 'server-only'
import { and, asc, count, desc, eq, ilike, ne, or, sql } from 'drizzle-orm'
import { connection } from 'next/server'
import { db } from '@/db'
import { colonias, datosFiscales, direccionesGuardadas, pedidos, user } from '@/db/schema'

export const ORDENES_CLIENTES = {
  ultimo: 'Último pedido',
  gastado: 'Más compras',
  recientes: 'Registro más reciente',
  nombre: 'Nombre',
} as const

export type OrdenClientes = keyof typeof ORDENES_CLIENTES

export function esOrdenClientes(v: unknown): v is OrdenClientes {
  return typeof v === 'string' && v in ORDENES_CLIENTES
}

type FiltrosClientes = {
  q: string
  orden: OrdenClientes
  pagina: number
  porPagina: number
}

// Totales por cliente (nombres de tabla escritos a mano: "user" va entre comillas porque es palabra reservada)
const numPedidos = sql<number>`(SELECT count(*) FROM pedidos p WHERE p.usuario_id = "user".id)`.mapWith(Number)
const totalPagado = sql<number>`(
  SELECT coalesce(sum(p.total_centavos), 0) FROM pedidos p
  WHERE p.usuario_id = "user".id AND p.estado_pago = 'pagado'
)`.mapWith(Number)
const ultimoPedido = sql<Date | null>`(SELECT max(p.creado_en) FROM pedidos p WHERE p.usuario_id = "user".id)`.mapWith(
  (v) => (v ? new Date(v) : null),
)

// Sin caché: son datos personales y cambian con cada pedido
export async function listarClientesAdmin({ q, orden, pagina, porPagina }: FiltrosClientes) {
  await connection()

  const condiciones = [ne(user.role, 'admin')]

  if (q) {
    // Escapa los comodines de LIKE que alguien pudiera escribir
    const texto = `%${q.replace(/[%_\\]/g, '\\$&')}%`
    const digitos = q.replace(/\D/g, '')
    const busqueda = [ilike(user.name, texto), ilike(user.email, texto)]
    if (digitos.length >= 3) busqueda.push(ilike(user.telefono, `%${digitos}%`))
    condiciones.push(or(...busqueda)!)
  }

  const filtro = and(...condiciones)

  const ordenSql = {
    ultimo: [sql`${ultimoPedido} DESC NULLS LAST`, desc(user.createdAt)],
    gastado: [sql`${totalPagado} DESC`, sql`${numPedidos} DESC`, asc(user.name)],
    recientes: [desc(user.createdAt)],
    nombre: [asc(user.name)],
  }[orden]

  const [filas, [{ total }]] = await Promise.all([
    db
      .select({
        id: user.id,
        nombre: user.name,
        email: user.email,
        telefono: user.telefono,
        registradoEn: user.createdAt,
        numPedidos,
        totalPagadoCentavos: totalPagado,
        ultimoPedidoEn: ultimoPedido,
      })
      .from(user)
      .where(filtro)
      .orderBy(...ordenSql)
      .limit(porPagina)
      .offset((pagina - 1) * porPagina),
    db.select({ total: count() }).from(user).where(filtro),
  ])

  return { filas, total }
}

export type FilaClienteAdmin = Awaited<ReturnType<typeof listarClientesAdmin>>['filas'][number]

// Ficha de un cliente: sus datos, pedidos, direcciones y datos de facturación
export async function obtenerClienteAdmin(id: string) {
  await connection()

  const [cliente] = await db
    .select({
      id: user.id,
      nombre: user.name,
      email: user.email,
      telefono: user.telefono,
      registradoEn: user.createdAt,
      privacidadVersion: user.privacidadVersionAceptada,
      legalesAceptadosEn: user.legalesAceptadosEn,
    })
    .from(user)
    .where(and(eq(user.id, id), ne(user.role, 'admin')))
    .limit(1)
  if (!cliente) return null

  const [listaPedidos, direcciones, fiscales] = await Promise.all([
    db
      .select({
        id: pedidos.id,
        folio: pedidos.folio,
        estadoPago: pedidos.estadoPago,
        estadoTrabajo: pedidos.estadoTrabajo,
        metodoPago: pedidos.metodoPago,
        fechaEntrega: pedidos.fechaEntrega,
        bloqueInicio: pedidos.bloqueInicio,
        bloqueFin: pedidos.bloqueFin,
        destinatarioNombre: pedidos.destinatarioNombre,
        coloniaNombre: pedidos.coloniaNombre,
        totalCentavos: pedidos.totalCentavos,
        codigoTexto: pedidos.codigoTexto,
        creadoEn: pedidos.creadoEn,
        productos: sql<string>`coalesce((
          SELECT string_agg(pi.cantidad || ' × ' || pi.nombre, ', ' ORDER BY pi.id)
          FROM pedido_items pi WHERE pi.pedido_id = pedidos.id
        ), '')`,
      })
      .from(pedidos)
      .where(eq(pedidos.usuarioId, id))
      .orderBy(desc(pedidos.creadoEn))
      .limit(200),
    db
      .select({
        id: direccionesGuardadas.id,
        alias: direccionesGuardadas.alias,
        destinatarioNombre: direccionesGuardadas.destinatarioNombre,
        destinatarioTelefono: direccionesGuardadas.destinatarioTelefono,
        calle: direccionesGuardadas.calle,
        referencias: direccionesGuardadas.referencias,
        tipoLugar: direccionesGuardadas.tipoLugar,
        nombreLugar: direccionesGuardadas.nombreLugar,
        coloniaNombre: colonias.nombre,
        cp: colonias.cp,
        usadoEn: direccionesGuardadas.usadoEn,
      })
      .from(direccionesGuardadas)
      .leftJoin(colonias, eq(direccionesGuardadas.coloniaId, colonias.id))
      .where(eq(direccionesGuardadas.usuarioId, id))
      .orderBy(desc(direccionesGuardadas.usadoEn)),
    db
      .select({
        id: datosFiscales.id,
        rfc: datosFiscales.rfc,
        razonSocial: datosFiscales.razonSocial,
        cp: datosFiscales.cp,
        regimen: datosFiscales.regimen,
        uso: datosFiscales.uso,
        correo: datosFiscales.correo,
        tieneConstancia: sql<boolean>`${datosFiscales.constanciaKey} IS NOT NULL`,
        usadoEn: datosFiscales.usadoEn,
      })
      .from(datosFiscales)
      .where(eq(datosFiscales.usuarioId, id))
      .orderBy(desc(datosFiscales.usadoEn)),
  ])

  // Totales: solo cuentan los pedidos pagados
  const pagados = listaPedidos.filter((p) => p.estadoPago === 'pagado')
  const totalPagadoCentavos = pagados.reduce((suma, p) => suma + p.totalCentavos, 0)

  // Códigos de descuento usados y cuántas veces
  const codigos = new Map<string, number>()
  for (const p of listaPedidos) if (p.codigoTexto) codigos.set(p.codigoTexto, (codigos.get(p.codigoTexto) ?? 0) + 1)

  return {
    ...cliente,
    pedidos: listaPedidos,
    direcciones,
    fiscales,
    resumen: {
      numPedidos: listaPedidos.length,
      numPagados: pagados.length,
      totalPagadoCentavos,
      ticketPromedioCentavos: pagados.length ? Math.round(totalPagadoCentavos / pagados.length) : 0,
      ultimoPedidoEn: listaPedidos[0]?.creadoEn ?? null,
    },
    codigos: [...codigos].map(([texto, veces]) => ({ texto, veces })),
  }
}

export type ClienteAdmin = NonNullable<Awaited<ReturnType<typeof obtenerClienteAdmin>>>