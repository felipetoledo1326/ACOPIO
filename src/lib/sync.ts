import { db, type Persona, type Tarea } from './db'
import { hoyISO, sumarDias } from './fecha'
import { supabase } from './supabase'

/* ---------- Estado observable (para la píldora de sincronización) ---------- */

export interface EstadoSync {
  enLinea: boolean
  sincronizando: boolean
  conServidor: boolean
  ultimoOk?: string
  error?: string
}

let estado: EstadoSync = { enLinea: navigator.onLine, sincronizando: false, conServidor: !!supabase }
const oyentes = new Set<() => void>()
const set = (p: Partial<EstadoSync>) => {
  estado = { ...estado, ...p }
  oyentes.forEach((f) => f())
}
export const suscribirSync = (f: () => void) => {
  oyentes.add(f)
  return () => oyentes.delete(f)
}
export const leerSync = () => estado

/* ---------- Conversión local ⇄ servidor ---------- */

const aFila = (t: Tarea) => ({
  id: t.id,
  supervisor_id: t.supervisorId,
  fecha: t.fecha,
  desde: t.desde,
  hasta: t.hasta,
  titulo: t.titulo,
  nota: t.nota,
  creada_en: t.creadaEn,
  editada_en: t.editadaEn,
  borrada: t.borrada === 1
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const deFila = (f: any): Tarea => ({
  id: f.id,
  supervisorId: f.supervisor_id,
  fecha: f.fecha,
  desde: String(f.desde).slice(0, 5),
  hasta: String(f.hasta).slice(0, 5),
  titulo: f.titulo,
  nota: f.nota ?? '',
  creadaEn: f.creada_en,
  editadaEn: f.editada_en,
  borrada: f.borrada ? 1 : 0,
  sync: 'ok'
})

/* ---------- Subida ---------- */

async function subirPendientes() {
  if (!supabase) return
  const cola = await db.tareas.where('sync').anyOf('pendiente', 'error').toArray()
  if (!cola.length) return
  // upsert por id: reintentar nunca duplica
  const r = await supabase.from('tareas').upsert(cola.map(aFila))
  if (r.error) {
    await db.tareas.bulkUpdate(cola.map((t) => ({ key: t.id, changes: { sync: 'error' as const, error: r.error.message } })))
    throw r.error
  }
  // solo se marca como subido lo que no cambió mientras subía
  await db.transaction('rw', db.tareas, async () => {
    for (const t of cola) {
      const ahora = await db.tareas.get(t.id)
      if (ahora && ahora.editadaEn === t.editadaEn) await db.tareas.update(t.id, { sync: 'ok', error: undefined })
    }
  })
}

/* ---------- Bajada ---------- */

/** Supervisor: sus tareas de los últimos 60 días. Jefe: las de todos, y la lista de personas. */
async function bajar(p: Persona) {
  if (!supabase) return
  const desde = sumarDias(hoyISO(), -60)
  let q = supabase.from('tareas').select('*').gte('fecha', desde)
  if (p.rol === 'supervisor') q = q.eq('supervisor_id', p.id)
  const [t, per] = await Promise.all([q, p.rol === 'jefe' ? supabase.from('perfiles').select('id,nombre,rol') : Promise.resolve(null)])
  if (t.error) throw t.error
  if (per?.data) await db.personas.bulkPut(per.data as Persona[])
  const filas = (t.data ?? []).map(deFila)
  await db.transaction('rw', db.tareas, async () => {
    const locales = new Map((await db.tareas.bulkGet(filas.map((f) => f.id))).filter(Boolean).map((x) => [x!.id, x!]))
    // nunca pisar un cambio local que aún no sube
    await db.tareas.bulkPut(filas.filter((f) => !locales.get(f.id) || locales.get(f.id)!.sync === 'ok'))
  })
}

/* ---------- Ciclo ---------- */

let enCurso: Promise<void> | null = null
let persona: Persona | null = null

export function fijarPersonaSync(p: Persona | null) {
  persona = p
  if (p) void sincronizar()
}

export function sincronizar(): Promise<void> {
  if (enCurso) return enCurso
  enCurso = (async () => {
    set({ enLinea: navigator.onLine })
    if (!supabase || !navigator.onLine || !persona) return
    const { data } = await supabase.auth.getSession()
    if (!data.session) {
      set({ error: 'Entra de nuevo para sincronizar' })
      return
    }
    set({ sincronizando: true, error: undefined })
    try {
      await subirPendientes()
      await bajar(persona)
      set({ ultimoOk: new Date().toISOString() })
    } catch (e) {
      set({ error: (e as Error).message })
    } finally {
      set({ sincronizando: false })
    }
  })().finally(() => {
    enCurso = null
  })
  return enCurso
}

export function iniciarSincronizacion() {
  const alCambiarRed = () => {
    set({ enLinea: navigator.onLine })
    if (navigator.onLine) void sincronizar()
  }
  window.addEventListener('online', alCambiarRed)
  window.addEventListener('offline', alCambiarRed)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sincronizar()
  })
  setInterval(() => void sincronizar(), 60_000)
}
