import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'

export type DatosHoja = {
  folio: string
  fechaTexto: string
  horario: string
  destinatarioNombre: string
  destinatarioTelefono: string
  lugar: string | null
  direccion: string[]
  referencias: string | null
  zona: string | null
  tarjeta: { enBlanco: boolean; para: string | null; mensaje: string | null; firma: string | null; anonimo: boolean }
  notas: string | null
  productos: { cantidad: number; nombre: string; diseno: string | null; imagen: string | null; ficha: string | null }[]
  qr: string | null
  floreria: { nombre: string; telefonos: string }
  impresoEn: string
  qrEntrega: string
}

type Nivel = 'normal' | 'compacto' | 'minimo' | 'micro'

const NIVELES: Nivel[] = ['normal', 'compacto', 'minimo', 'micro']

// Parámetros de cada nivel: escala de letra y espacios, tamaño de foto y QR, columnas de productos
function parametros(nivel: Nivel) {
  const k = nivel === 'normal' ? 1 : nivel === 'compacto' ? 0.85 : nivel === 'minimo' ? 0.75 : 0.62
  return {
    k,
    t: (n: number, min = 7) => Math.max(min, Math.round(n * k * 10) / 10), // tamaño de letra
    e: (n: number) => Math.round(n * k), // espacios
    foto: nivel === 'normal' ? 74 : nivel === 'compacto' ? 52 : nivel === 'minimo' ? 40 : 32,
    qr: nivel === 'normal' ? 76 : nivel === 'micro' ? 50 : 60,
    dosColumnas: nivel === 'minimo' || nivel === 'micro',
    colCantidad: nivel === 'minimo' || nivel === 'micro' ? 30 : Math.round(60 * k),
    interlineaFicha: nivel === 'micro' ? 1.15 : 1.3,
  }
}

// Renglones que ocupa un texto en un ancho dado (Helvetica: ~0.55 del tamaño por letra)
function renglones(texto: string | null | undefined, anchoPt: number, letra: number) {
  if (!texto) return 0
  const porRenglon = Math.max(8, Math.floor(anchoPt / (letra * 0.55)))
  return texto.split('\n').reduce((s, l) => s + Math.max(1, Math.ceil(l.length / porRenglon)), 0)
}

// Altura aproximada de la hoja con un nivel, en puntos
function alturaEstimada(d: DatosHoja, nivel: Nivel) {
  const p = parametros(nivel)
  const { t, e } = p
  const ancho = 612 - 2 * e(28) // carta: 612 pt de ancho
  const r = (letra: number) => letra * 1.25 // alto de un renglón

  let alto = 10 + e(6) // arriba
  alto += 2 * e(8) + r(t(11)) + e(6) + r(t(7.5)) * renglones('X'.repeat(130), ancho - 20, t(7.5)) + e(10) // checklist
  alto += r(t(12)) + 2 * e(6) // título
  alto += 2 * r(t(17)) + e(6) // fecha, folio y horario
  // Quién recibe y dónde
  const anchoDomicilio = (ancho - (d.qr ? p.qr + 16 : 0)) / 2 - 2 * e(6)
  const lineasDomicilio = renglones(d.lugar, anchoDomicilio, t(12)) + d.direccion.reduce((s, l) => s + renglones(l, anchoDomicilio, t(12)), 0)
  alto += 2 * e(6) + r(t(7)) + r(t(12)) // fila de recibe / teléfono
  alto += Math.max(d.qr ? p.qr + 22 : 0, 2 * e(6) + r(t(7)) + lineasDomicilio * r(t(12)) + (d.zona ? r(t(9)) : 0)) + e(8)
  // Tarjeta
  const tarjeta = d.tarjeta.enBlanco || !d.tarjeta.mensaje ? 1 : renglones(d.tarjeta.mensaje, ancho - 2 * e(6), t(10)) + 2
  alto += 2 * e(6) + r(t(7)) + tarjeta * r(t(10)) + e(8)
  // Comentarios
  if (d.notas) alto += 2 * e(6) + r(t(7)) + renglones(d.notas, ancho - 2 * e(6), t(9)) * r(t(9)) + e(8)
  // Productos
  const anchoDescripcion = (p.dosColumnas ? ancho / 2 : ancho) - p.colCantidad - (p.foto + 6) - 2 * e(6)
  const filas = d.productos.map((x) => {
    const texto =
      2 * e(6) +
      (renglones(x.nombre, anchoDescripcion, t(10)) + (x.diseno ? 1 : 0)) * r(t(10)) +
      (x.ficha ? 2 * e(5) + e(5) + r(t(7)) + renglones(x.ficha, anchoDescripcion - 2 * e(5), t(8.5)) * t(8.5) * p.interlineaFicha : 0)
    return Math.max(p.foto + 6, texto)
  })
  let altoProductos = 0
  if (p.dosColumnas) for (let i = 0; i < filas.length; i += 2) altoProductos += Math.max(filas[i], filas[i + 1] ?? 0)
  else altoProductos = filas.reduce((s, h) => s + h, 0)
  alto += r(t(9)) + 2 * e(6) + altoProductos + e(16)
  // Repartidor y firmas
  alto += e(16) + e(84) + 2 * e(8) + e(24) + 24
  return alto
}

// Tolerancia de cada nivel, medida con PDFs reales: con una columna la estimación sale un poco
// por arriba de la altura real; con dos columnas queda casi exacta
const TOLERANCIA: Record<Nivel, number> = { normal: 1.02, compacto: 1.02, minimo: 0.995, micro: 1 }

// El nivel más grande que cabe en una hoja carta (792 pt de alto)
function nivelDe(d: DatosHoja): Nivel {
  return NIVELES.find((n) => alturaEstimada(d, n) <= TOLERANCIA[n] * (792 - 2 * parametros(n).e(28))) ?? 'micro'
}

// Estilos según el nivel. La letra nunca baja de 7 pt (las etiquetas, de 6)
function estilos(nivel: Nivel) {
  const { t, e, foto, qr, dosColumnas, colCantidad, interlineaFicha } = parametros(nivel)

  return {
    foto,
    dosColumnas,
    s: StyleSheet.create({
      pagina: { padding: e(28), fontSize: t(9), fontFamily: 'Helvetica', color: '#111' },
      arriba: { flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: '#555', marginBottom: e(6) },
      checklist: { borderWidth: 1, borderColor: '#111', padding: e(8), marginBottom: e(10) },
      checklistTitulo: { fontFamily: 'Helvetica-Bold', fontSize: t(11), textAlign: 'center', marginBottom: e(6) },
      checkFila: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
      casilla: { width: 9, height: 9, borderWidth: 1, borderColor: '#111', marginRight: 6 },
      checkTexto: { fontSize: t(7.5), textTransform: 'uppercase' },
      titulo: { fontFamily: 'Helvetica-Bold', fontSize: t(12), textAlign: 'center', marginVertical: e(6) },
      encabezado: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: e(6) },
      negrita: { fontFamily: 'Helvetica-Bold' },
      textBase: { fontSize: t(12) },
      aviso: { fontSize: t(12), color: '#ff0000', marginTop: 2 },
      folio: { fontFamily: 'Helvetica-Bold', fontSize: t(17), textAlign: 'right' },
      horario: { fontFamily: 'Helvetica-Bold', fontSize: t(17), color: '#ff0000', textAlign: 'right' },
      caja: { borderWidth: 1, borderColor: '#999', marginBottom: e(8) },
      fila: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#ccc' },
      celda: { flex: 1, padding: e(6) },
      celdaBorde: { flex: 1, padding: e(6), borderLeftWidth: 1, borderColor: '#ccc' },
      etiqueta: { fontSize: t(7, 6), color: '#555', textTransform: 'uppercase', marginBottom: 2 },
      qrCaja: { width: qr + 16, padding: e(6), borderLeftWidth: 1, borderColor: '#ccc', alignItems: 'center' },
      qr: { width: qr, height: qr },
      qrTexto: { fontSize: 6.5, textAlign: 'center', color: '#555', marginTop: 2 },
      mensaje: { fontSize: t(10), fontFamily: 'Helvetica-Oblique', marginTop: 2 },
      tabla: { borderWidth: 1, borderColor: '#999', marginBottom: e(16) },
      tablaEncabezado: { flexDirection: 'row', backgroundColor: '#eee', borderBottomWidth: 1, borderColor: '#999' },
      colCantidad: { width: colCantidad, padding: e(6), textAlign: 'center' },
      colFoto: { width: foto + 6, padding: 3 },
      colDescripcion: { flex: 1, padding: e(6) },
      foto: { width: foto, height: foto, objectFit: 'cover' },
      ficha: { marginTop: e(5), padding: e(5), backgroundColor: '#f4f4f4', borderRadius: 3 },
      firmas: { flexDirection: 'row', justifyContent: 'space-between', marginTop: e(24) },
      firma: { width: '45%', borderTopWidth: 1, borderColor: '#111', paddingTop: 4, fontSize: 8, textAlign: 'center' },
      repartidor: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#111', padding: e(8), marginTop: e(16) },
      repartidorQr: { width: e(84), height: e(84), marginRight: 10 },
      cantidad: { fontSize: t(14), fontFamily: 'Helvetica-Bold' },
      nombreProducto: { fontSize: t(10) },
      fichaTexto: { fontSize: t(8.5), lineHeight: interlineaFicha },
      cajaTexto: { padding: e(6) },
    }),
  }
}

// Textos capturados en Windows traen "\r" en los saltos de línea: el PDF no sabe dibujarlo
const sinRetorno = (t: string | null) => (t ? t.replace(/\r/g, '') : t)

function limpiar(d: DatosHoja): DatosHoja {
  return {
    ...d,
    referencias: sinRetorno(d.referencias),
    notas: sinRetorno(d.notas),
    tarjeta: { ...d.tarjeta, mensaje: sinRetorno(d.tarjeta.mensaje) },
    productos: d.productos.map((p) => ({ ...p, ficha: sinRetorno(p.ficha) })),
  }
}

export function HojaEntrega({ d: original }: { d: DatosHoja }) {
  const d = limpiar(original)
  const nivel = nivelDe(d)
  const { s, dosColumnas } = estilos(nivel)
  const checklist = [
    'Verificar pedido y datos de entrega; solicitar nombre, firma y parentesco de quien recibe; reportar entrega o incidencias.',
  ]

  return (
    <Page size="LETTER" style={s.pagina}>
      <View style={s.arriba}>
        <Text>{d.floreria.nombre}</Text>
        <Text>Impreso: {d.impresoEn}</Text>
      </View>

      {/* Checklist */}
      <View style={s.checklist}>
        <Text style={s.checklistTitulo}>IMPORTANTE: VALIDAR ANTES DE SALIR A RUTA</Text>
        {checklist.map((t) => (
          <View key={t} style={s.checkFila}>
            <View style={s.casilla} />
            <Text style={s.checkTexto}>{t}</Text>
          </View>
        ))}
      </View>

      <Text style={s.titulo}>INFORMACIÓN DE ENTREGA</Text>

      <View style={s.encabezado}>
        <Text style={s.textBase}>
          <Text style={s.negrita}>Fecha de entrega: </Text>
          {d.fechaTexto}
        </Text>
        <View>
          <Text style={s.folio}>Pedido {d.folio}</Text>
          <Text style={s.horario}>Horario: {d.horario}</Text>
        </View>
      </View>

      {/* Quién recibe y dónde */}
      <View style={s.caja}>
        <View style={s.fila}>
          <View style={s.celda}>
            <Text style={s.etiqueta}>Recibe</Text>
            <Text style={[s.negrita, s.textBase]}>{d.destinatarioNombre}</Text>
          </View>
          <View style={s.celdaBorde}>
            <Text style={s.etiqueta}>Teléfono</Text>
            <Text style={[s.negrita, s.textBase]}>{d.destinatarioTelefono}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <View style={s.celda}>
            <Text style={s.etiqueta}>Domicilio</Text>
            {d.lugar && <Text style={[s.negrita, s.textBase]}>{d.lugar}</Text>}
            {d.direccion.map((linea) => <Text key={linea} style={s.textBase}>{linea}</Text>)}
            {d.zona && <Text style={{ color: '#555', marginTop: 2 }}>Zona: {d.zona}</Text>}
          </View>
          <View style={s.celdaBorde}>
            <Text style={s.etiqueta}>Referencias</Text>
            <Text style={s.textBase}>{d.referencias || 'Sin referencias'}</Text>
          </View>
          {d.qr && (
            <View style={s.qrCaja}>
              <Image src={d.qr} style={s.qr} />
              <Text style={s.qrTexto}>Escanea para abrir la ruta</Text>
            </View>
          )}
        </View>
      </View>

      {/* Tarjeta */}
      <View style={[s.caja, s.cajaTexto]}>
        <Text style={s.etiqueta}>Mensaje de la tarjeta</Text>
        {d.tarjeta.enBlanco ? (
          <Text style={s.negrita}>TARJETA EN BLANCO</Text>
        ) : d.tarjeta.mensaje ? (
          <>
            {d.tarjeta.para && <Text>Para: {d.tarjeta.para}</Text>}
            <Text style={s.mensaje}>{d.tarjeta.mensaje}</Text>
            <Text style={{ marginTop: 3 }}>{d.tarjeta.anonimo ? '— Anónimo' : d.tarjeta.firma ? `— ${d.tarjeta.firma}` : ''}</Text>
          </>
        ) : (
          <Text>Sin tarjeta</Text>
        )}
      </View>

      {d.notas && (
        <View style={[s.caja, s.cajaTexto]}>
          <Text style={s.etiqueta}>Comentarios del cliente</Text>
          <Text>{d.notas}</Text>
        </View>
      )}

      {/* Productos, sin precios. Con muchos productos van en dos columnas */}
      <View style={s.tabla}>
        <View style={s.tablaEncabezado}>
          <Text style={[s.colCantidad, s.negrita]}>Cant.</Text>
          <Text style={[s.colFoto, s.negrita]}>Foto</Text>
          <Text style={[s.colDescripcion, s.negrita]}>Descripción</Text>
          {dosColumnas && (
            <>
              <Text style={[s.colCantidad, s.negrita, { borderLeftWidth: 1, borderColor: '#999' }]}>Cant.</Text>
              <Text style={[s.colFoto, s.negrita]}>Foto</Text>
              <Text style={[s.colDescripcion, s.negrita]}>Descripción</Text>
            </>
          )}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {d.productos.map((p, i) => {
            const bordeArriba = dosColumnas ? i > 1 : i > 0
            const bordeIzquierdo = dosColumnas && i % 2 === 1
            return (
              <View
                key={i}
                wrap={false}
                style={[
                  { flexDirection: 'row', alignItems: 'center', width: dosColumnas ? '50%' : '100%' },
                  bordeArriba ? { borderTopWidth: 1, borderColor: '#ccc' } : {},
                  bordeIzquierdo ? { borderLeftWidth: 1, borderColor: '#999' } : {},
                ]}
              >
                <Text style={[s.colCantidad, s.cantidad]}>{p.cantidad}</Text>
                <View style={s.colFoto}>{p.imagen && <Image src={p.imagen} style={s.foto} />}</View>
                <View style={s.colDescripcion}>
                  <Text style={s.nombreProducto}>{p.nombre}</Text>
                  {p.diseno && <Text style={[s.nombreProducto, s.negrita, { marginTop: 2 }]}>Diseño: {p.diseno}</Text>}
                  {p.ficha && (
                    <View style={s.ficha}>
                      <Text style={s.etiqueta}>Ficha técnica</Text>
                      <Text style={s.fichaTexto}>{p.ficha}</Text>
                    </View>
                  )}
                </View>
              </View>
            )
          })}
        </View>
      </View>

      <View style={s.repartidor} wrap={false}>
        <Image src={d.qrEntrega} style={s.repartidorQr} />
        <View style={{ flex: 1 }}>
          <Text style={[s.negrita, { fontSize: 11, marginBottom: 3 }]}>REPARTIDOR: REGISTRA LA ENTREGA</Text>
          <Text style={s.aviso}>Al llegar, escanea este código con tu celular. Marca Entregado y toma la foto, o No entregado y elige el motivo.</Text>
        </View>
      </View>

      <View style={s.firmas} wrap={false}>
        <Text style={s.firma}>Nombre, firma y parentesco de quien recibe</Text>
        <Text style={s.firma}>Fecha y hora de entrega</Text>
      </View>
    </Page>
  )
}

export function DocumentoEntregas({ hojas }: { hojas: DatosHoja[] }) {
  return (
    <Document title={hojas.length === 1 ? `Entrega ${hojas[0].folio}` : 'Entregas'}>
      {hojas.map((d) => <HojaEntrega key={d.folio} d={d} />)}
    </Document>
  )
}