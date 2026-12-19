/** Comprime una foto de la cámara en el dispositivo antes de guardarla. */
async function redimensionar(archivo: Blob, lado: number, calidad: number): Promise<Blob> {
  const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
  const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * escala)
  const h = Math.round(bmp.height * escala)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return new Promise((ok, mal) =>
    canvas.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo procesar la foto'))), 'image/jpeg', calidad)
  )
}

export async function huella(blob: Blob): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export interface FotoProcesada {
  blob: Blob
  thumb: Blob
  hash: string
}

/** Foto principal ~1600 px (unos 300 KB) y miniatura de 360 px para listas y calendario. */
export async function procesarFoto(archivo: Blob): Promise<FotoProcesada> {
  const blob = await redimensionar(archivo, 1600, 0.74)
  const thumb = await redimensionar(blob, 360, 0.7)
  return { blob, thumb, hash: await huella(blob) }
}

export function tamano(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toLocaleString('es-CL', { maximumFractionDigits: 1 })} MB`
}
