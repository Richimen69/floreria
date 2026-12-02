// Reduce una foto del celular a máximo 1600 px en JPEG, antes de subirla
export async function comprimirFoto(archivo: File, lado = 1600, calidad = 0.8): Promise<File> {
  try {
    const bitmap = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
    const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height))
    const lienzo = document.createElement('canvas')
    lienzo.width = Math.round(bitmap.width * escala)
    lienzo.height = Math.round(bitmap.height * escala)
    lienzo.getContext('2d')!.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height)
    const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/jpeg', calidad))
    return blob ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : archivo
  } catch {
    return archivo // si el navegador no puede, se sube la original
  }
}