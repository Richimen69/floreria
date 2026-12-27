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

// Qué tan cargado viene el pedido, para que siempre quepa en una hoja
function nivelDe(d: DatosHoja): Nivel {
  const lineasFicha = d.productos.reduce((s, p) => s + (p.ficha ? p.ficha.split('\n').length + Math.floor(p.ficha.length / 90) : 0), 0)
  const extra = (d.tarjeta.mensaje && d.tarjeta.mensaje.length > 120 ? 0.5 : 0) + (d.notas && d.notas.length > 80 ? 0.5 : 0)
  const carga = d.productos.length + lineasFicha / 5 + extra
  if (carga <= 2.5) return 'normal'
  if (carga <= 4.5) return 'compacto'
  if (carga <= 8) return 'minimo'
  return 'micro'
}

// Estilos según el nivel. La letra nunca baja de 7 pt (las etiquetas, de 6)
function estilos(nivel: Nivel) {
  const k = nivel === 'normal' ? 1 : nivel === 'compacto' ? 0.85 : nivel === 'minimo' ? 0.75 : 0.62
  const t = (n: number, min = 7) => Math.max(min, Math.round(n * k * 10) / 10) // tamaño de letra
  const e = (n: number) => Math.round(n * k) // espacios
  const foto = nivel === 'normal' ? 74 : nivel === 'compacto' ? 52 : nivel === 'minimo' ? 40 : 32
  const qr = nivel === 'normal' ? 76 : nivel === 'micro' ? 50 : 60

  return {
    foto,
    dosColumnas: nivel === 'minimo' || nivel === 'micro',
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
      colCantidad: { width: nivel === 'minimo' || nivel === 'micro' ? 30 : e(60), padding: e(6), textAlign: 'center' },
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
      fichaTexto: { fontSize: t(8.5), lineHeight: nivel === 'micro' ? 1.15 : 1.3 },
      cajaTexto: { padding: e(6) },
    }),
  }
}

export function HojaEntrega({ d }: { d: DatosHoja }) {
  const { s, dosColumnas } = estilos(nivelDe(d))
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