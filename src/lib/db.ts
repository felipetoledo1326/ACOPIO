import Dexie, { type EntityTable } from 'dexie'

/** Estado de revisión del supervisor. */
export type Estado = 'por_validar' | 'validado' | 'incidencia'
/** Estado de subida al servidor. "local" = dato de ejemplo que nunca se sube. */
export type SyncEstado = 'pendiente' | 'subiendo' | 'ok' | 'error' | 'local'

export interface Punto {
  id: string
  nombre: string
  direccion: string
  comuna: string
  materiales: string[]
}

/** Un punto asignado a un camión/operador en una fecha (la ruta del día). */
export interface Parada {
  id: string
  fecha: string // YYYY-MM-DD
  puntoId: string
  orden: number
  operador: string
  camion: string
}

export interface Retiro {
  id: string
  puntoId: string
  paradaId?: string
  tipo: 'retiro' | 'incidencia'
  material?: string
  cantidad?: number
  unidad: 'kg'
  incidencia?: string
  nota?: string
  operador: string
  camion: string
  /** Hora del teléfono al guardar. */
  capturadoEn: string
  /** Hora del servidor al recibirlo (se llena al sincronizar). */
  recibidoEn?: string
  estado: Estado
  version: number
  sync: SyncEstado
  error?: string
}

export interface Foto {
  id: string
  retiroId: string
  blob?: Blob
  thumb?: Blob
  /** Ruta en Supabase Storage cuando ya subió o vino del servidor. */
  path?: string
  hash: string
  tomadaEn: string
  sync: SyncEstado
}

/** Historial: solo se agrega, nunca se edita. */
export interface Evento {
  id: string
  retiroId: string
  tipo: 'creado' | 'sincronizado' | 'validado' | 'corregido' | 'incidencia'
  detalle: string
  autor: string
  en: string
  antes?: Partial<Retiro>
  despues?: Partial<Retiro>
  sync: SyncEstado
}

export interface Ajuste {
  clave: string
  valor: string
}

export const db = new Dexie('acopio') as Dexie & {
  puntos: EntityTable<Punto, 'id'>
  paradas: EntityTable<Parada, 'id'>
  retiros: EntityTable<Retiro, 'id'>
  fotos: EntityTable<Foto, 'id'>
  eventos: EntityTable<Evento, 'id'>
  ajustes: EntityTable<Ajuste, 'clave'>
}

db.version(1).stores({
  puntos: 'id, nombre, comuna',
  paradas: 'id, fecha, puntoId, [fecha+orden]',
  retiros: 'id, puntoId, paradaId, capturadoEn, sync, estado',
  fotos: 'id, retiroId, sync',
  eventos: 'id, retiroId, en, sync',
  ajustes: 'clave'
})

export const uid = () => crypto.randomUUID()

export async function getAjuste(clave: string, porDefecto = ''): Promise<string> {
  return (await db.ajustes.get(clave))?.valor ?? porDefecto
}

export async function setAjuste(clave: string, valor: string) {
  await db.ajustes.put({ clave, valor })
}

/** Pide al navegador no borrar los datos locales cuando falte espacio. */
export async function pedirAlmacenamientoPersistente() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist()
    }
  } catch {
    /* algunos navegadores no lo soportan */
  }
}
