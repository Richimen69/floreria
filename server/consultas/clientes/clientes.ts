import 'server-only'
import { and, count, desc, eq, ilike, isNull, ne, or, sql, type SQL } from 'drizzle-orm'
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

export const TIPOS_CLIENTE = { todos: 'Todos', cuenta: 'Con cuenta', invitados: 'Invitados' } as const
export type TipoCliente = keyof typeof TIPOS_CLIENTE

export function esTipoCliente(v: unknown): v is TipoCliente {
  return typeof v === 'string' && v in TIPOS_CLIENTE
}

type FiltrosClientes = {
  q: string
  orden: OrdenClientes
  tipo: TipoCliente
  pagina: number
  porPagina: number
}

export type FilaClienteAdmin = {
  clave: string
  href: string
  invitado: boolean
  nombre: string
  email: string
  telefono: string | null
  registradoEn: Date // invitados: fecha de su primer pedido
  numPedidos: number
  totalPagadoCentavos: number
  ultimoPedidoEn: Date | null
}

// Enlace a la ficha de un invitado (se identifica por su correo)
export const hrefInvitado = (correo: string) => `/admin/clientes/invitado?correo=${encodeURIComponent(correo)}`

const escaparLike = (q: string) => `%${q.replace(/[%_\\]/g, '\\$&')}%`

// Totales por cliente (nombres de tabla escritos a mano: "user" va entre comillas porque es palabra reservada)
const numPedidos = sql<number>`(SELECT count(*) FROM pedidos p WHERE p.usuario_id = "user".id)`.mapWith(Number)
const totalPagado = sql<number>`(
  SELECT coalesce(sum(p.total_centavos), 0) FROM pedidos p
  WHERE p.usuario_id = "user".id AND p.estado_pago = 'pagado'
)`.mapWith(Number)
const ultimoPedido = sql<Date | null>`(SELECT max(p.creado_en) FROM pedidos p WHERE p.usuario_id = "user".id)`.mapWith(
  (v) => (v ? new Date(v) : null),
)

// Sin caché: son datos personales y cambian con cada pedido.
// Junta clientes con cuenta e invitados (pedidos sin cuenta, agrupados por correo) y pagina aquí.
export async function listarClientesAdmin({ q, orden, tipo, pagina, porPagina }: FiltrosClientes) {
  await connection()

  const digitos = q.replace(/\D/g, '')

  // Con cuenta
  const condiciones: SQL[] = [ne(user.role, 'admin')]
  if (q) {
    const busqueda = [ilike(user.name, escaparLike(q)), ilike(user.email, escaparLike(q))]
    if (digitos.length >= 3) busqueda.push(ilike(user.telefono, `%${digitos}%`))
    condiciones.push(or(...busqueda)!)
  }

  // Invitados
  const condicionesInvitado: SQL[] = [isNull(pedidos.usuarioId)]
  if (q) {
    const busqueda = [ilike(pedidos.compradorNombre, escaparLike(q)), ilike(pedidos.compradorEmail, escaparLike(q))]
    if (digitos.length >= 3) busqueda.push(ilike(pedidos.compradorTelefono, `%${digitos}%`))
    condicionesInvitado.push(or(...busqueda)!)
  }
  const correoInvitado = sql<string>`lower(${pedidos.compradorEmail})`

  const [conCuenta, invitados] = await Promise.all([
    tipo === 'invitados'
      ? []
      : db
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
        .where(and(...condiciones)),
    tipo === 'cuenta'
      ? []
      : db
        .select({
          email: correoInvitado,
          // Nombre y celular del pedido más reciente
          nombre: sql<string>`(array_agg(${pedidos.compradorNombre} ORDER BY ${pedidos.creadoEn} DESC))[1]`,
          telefono: sql<string | null>`(array_agg(${pedidos.compradorTelefono} ORDER BY ${pedidos.creadoEn} DESC))[1]`,
          primerPedidoEn: sql<Date>`min(${pedidos.creadoEn})`.mapWith((v) => new Date(v)),
          numPedidos: count(),
          totalPagadoCentavos: sql<number>`coalesce(sum(${pedidos.totalCentavos}) FILTER (WHERE ${pedidos.estadoPago} = 'pagado'), 0)`.mapWith(Number),
          ultimoPedidoEn: sql<Date>`max(${pedidos.creadoEn})`.mapWith((v) => new Date(v)),
        })
        .from(pedidos)
        .where(and(...condicionesInvitado))
        .groupBy(correoInvitado),
  ])

  const todos: FilaClienteAdmin[] = [
    ...conCuenta.map((c) => ({
      clave: c.id,
      href: `/admin/clientes/${c.id}`,
      invitado: false,
      nombre: c.nombre,
      email: c.email,
      telefono: c.telefono,
      registradoEn: c.registradoEn,
      numPedidos: c.numPedidos,
      totalPagadoCentavos: c.totalPagadoCentavos,
      ultimoPedidoEn: c.ultimoPedidoEn,
    })),
    ...invitados.map((i) => ({
      clave: `invitado:${i.email}`,
      href: hrefInvitado(i.email),
      invitado: true,
      nombre: i.nombre || 'Sin nombre',
      email: i.email,
      telefono: i.telefono,
      registradoEn: i.primerPedidoEn,
      numPedidos: i.numPedidos,
      totalPagadoCentavos: i.totalPagadoCentavos,
      ultimoPedidoEn: i.ultimoPedidoEn,
    })),
  ]

  const t = (d: Date | null) => d?.getTime() ?? -Infinity
  const comparar: Record<OrdenClientes, (a: FilaClienteAdmin, b: FilaClienteAdmin) => number> = {
    ultimo: (a, b) => t(b.ultimoPedidoEn) - t(a.ultimoPedidoEn) || t(b.registradoEn) - t(a.registradoEn),
    gastado: (a, b) => b.totalPagadoCentavos - a.totalPagadoCentavos || b.numPedidos - a.numPedidos || a.nombre.localeCompare(b.nombre, 'es'),
    recientes: (a, b) => t(b.registradoEn) - t(a.registradoEn),
    nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
  }
  todos.sort(comparar[orden])

  return { filas: todos.slice((pagina - 1) * porPagina, pagina * porPagina), total: todos.length }
}

// Pedidos de un cliente (con cuenta o invitado)
function consultarPedidos(condicion: SQL | undefined) {
  return db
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
      compradorNombre: pedidos.compradorNombre,
      compradorTelefono: pedidos.compradorTelefono,
      productos: sql<string>`coalesce((
        SELECT string_agg(pi.cantidad || ' × ' || pi.nombre, ', ' ORDER BY pi.id)
        FROM pedido_items pi WHERE pi.pedido_id = pedidos.id
      ), '')`,
    })
    .from(pedidos)
    .where(condicion)
    .orderBy(desc(pedidos.creadoEn))
    .limit(200)
}

type PedidoCliente = Awaited<ReturnType<typeof consultarPedidos>>[number]

// Totales (solo cuentan los pedidos pagados) y códigos usados
function resumir(listaPedidos: PedidoCliente[]) {
  const pagados = listaPedidos.filter((p) => p.estadoPago === 'pagado')
  const totalPagadoCentavos = pagados.reduce((suma, p) => suma + p.totalCentavos, 0)

  const codigos = new Map<string, number>()
  for (const p of listaPedidos) if (p.codigoTexto) codigos.set(p.codigoTexto, (codigos.get(p.codigoTexto) ?? 0) + 1)

  return {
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

// Ficha de un cliente con cuenta: sus datos, pedidos, direcciones y datos de facturación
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
    consultarPedidos(eq(pedidos.usuarioId, id)),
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

  return { ...cliente, invitado: false, pedidos: listaPedidos, direcciones, fiscales, ...resumir(listaPedidos) }
}

// Ficha de un invitado: todos sus pedidos sin cuenta con ese correo
export async function obtenerInvitadoAdmin(correo: string) {
  await connection()
  const email = correo.trim().toLowerCase()

  const listaPedidos = await consultarPedidos(and(isNull(pedidos.usuarioId), sql`lower(${pedidos.compradorEmail}) = ${email}`))
  if (listaPedidos.length === 0) return null

  const reciente = listaPedidos[0]
  return {
    id: `invitado:${email}`,
    nombre: reciente.compradorNombre || 'Sin nombre',
    email,
    telefono: reciente.compradorTelefono,
    registradoEn: listaPedidos[listaPedidos.length - 1].creadoEn, // su primer pedido
    privacidadVersion: null as string | null,
    legalesAceptadosEn: null as Date | null,
    invitado: true,
    pedidos: listaPedidos,
    direcciones: [] as ClienteAdmin['direcciones'], // sin cuenta no se guardan
    fiscales: [] as ClienteAdmin['fiscales'],
    ...resumir(listaPedidos),
  }
}

export type ClienteAdmin = NonNullable<Awaited<ReturnType<typeof obtenerClienteAdmin>>>
