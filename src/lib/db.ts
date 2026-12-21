import Dexie, { type EntityTable } from 'dexie'

export type Rol = 'supervisor' | 'jefe'
/** pendiente = cambio local que aún no sube. local = dato de ejemplo (modo demo). */
export type SyncEstado = 'pendiente' | 'ok' | 'error' | 'local'

export interface Persona {
  id: string
  nombre: string
  rol: Rol
}

export interface Tarea {
  id: string
  supervisorId: string
  fecha: string // YYYY-MM-DD
  desde: string // HH:MM
  hasta: string // HH:MM
  titulo: string
  nota: string
  creadaEn: string // ISO
  editadaEn: string // ISO
  /** 1 = borrada. Se conserva para que el borrado también se sincronice. */
  borrada: 0 | 1
  sync: SyncEstado
  error?: string
}

export interface Ajuste {
  clave: string
  valor: string
}

export const db = new Dexie('jornada') as Dexie & {
  personas: EntityTable<Persona, 'id'>
  tareas: EntityTable<Tarea, 'id'>
  ajustes: EntityTable<Ajuste, 'clave'>
}

db.version(1).stores({
  personas: 'id, rol',
  tareas: 'id, fecha, [supervisorId+fecha], sync',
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
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch {
    /* algunos navegadores no lo soportan */
  }
}
