import { db, type Evento, type Foto, type Retiro, type SyncEstado } from './db'
import { BUCKET_FOTOS, supabase } from './supabase'

/* ---------- Estado observable (para la píldora de sincronización) ---------- */

export interface EstadoSync {
  enLinea: boolean
  sincronizando: boolean
  ultimoIntento?: string
  ultimoOk?: string
  error?: string
  conServidor: boolean
  sesion: boolean
}

let estado: EstadoSync = {
  enLinea: navigator.onLine,
  sincronizando: false,
  conServidor: !!supabase,
  sesion: false
}
const oyentes = new Set<() => void>()
const set = (p: Partial<EstadoSync>) => {
  estado = { ...estado, ...p }
  oyentes.forEach((f) => f())
}
export const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => oyentes.delete(f)
}
export const leerEstado = () => estado

/* ---------- Conversión local ⇄ servidor ---------- */

const aFilaRetiro = (r: Retiro) => ({
  id: r.id,
  punto_id: r.puntoId,
  parada_id: r.paradaId ?? null,
  tipo: r.tipo,
  material: r.material ?? null,
  cantidad: r.cantidad ?? null,
  unidad: r.unidad,
  incidencia: r.incidencia ?? null,
  nota: r.nota ?? null,
  operador: r.operador,
  camion: r.camion,
  capturado_en: r.capturadoEn,
  estado: r.estado,
  version: r.version
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const deFilaRetiro = (f: any): Retiro => ({
  id: f.id,
  puntoId: f.punto_id,
  paradaId: f.parada_id ?? undefined,
  tipo: f.tipo,
  material: f.material ?? undefined,
  cantidad: f.cantidad == null ? undefined : Number(f.cantidad),
  unidad: 'kg',
  incidencia: f.incidencia ?? undefined,
  nota: f.nota ?? undefined,
  operador: f.operador,
  camion: f.camion,
  capturadoEn: f.capturado_en,
  recibidoEn: f.recibido_en,
  estado: f.estado,
  version: f.version,
  sync: 'ok'
})

const aFilaEvento = (e: Evento) => ({
  id: e.id,
  retiro_id: e.retiroId,
  tipo: e.tipo,
  detalle: e.detalle,
  autor: e.autor,
  en: e.en,
  antes: e.antes ?? null,
  despues: e.despues ?? null
})

/* ---------- Subida ---------- */

/** Registra la fila de una foto cuyo archivo ya está en el almacenamiento. */
async function registrarFoto(f: Foto) {
  if (!supabase || !f.path) return
  const path = f.path
  const fila = await supabase.from('fotos').upsert({ id: f.id, retiro_id: f.retiroId, path, hash: f.hash, tomada_en: f.tomadaEn })
  if (fila.error) throw fila.error
  await db.fotos.update(f.id, { path, sync: 'ok' })
}

async function subirRetiro(r: Retiro) {
  if (!supabase) return
  await db.retiros.update(r.id, { sync: 'subiendo' })
  try {
    const fotos = await db.fotos.where('retiroId').equals(r.id).toArray()
    // 1) el archivo de la foto va al almacenamiento primero
    for (const f of fotos) {
      if (f.sync !== 'ok' && f.blob) {
        const path = `${f.retiroId}/${f.id}.jpg`
        const up = await supabase.storage.from(BUCKET_FOTOS).upload(path, f.blob, { contentType: 'image/jpeg', upsert: true })
        if (up.error) throw up.error
        await db.fotos.update(f.id, { path })
      }
    }
    // 2) el registro (idempotente: mismo id = mismo registro, nunca duplica)
    const res = await supabase.from('retiros').upsert(aFilaRetiro(r)).select('recibido_en').single()
    if (res.error) throw res.error
    // 3) la fila de cada foto, que apunta al registro
    for (const f of await db.fotos.where('retiroId').equals(r.id).toArray()) {
      if (f.sync !== 'ok') await registrarFoto(f)
    }
    const primeraVez = !r.recibidoEn
    await db.retiros.update(r.id, { sync: 'ok', error: undefined, recibidoEn: res.data.recibido_en })
    if (primeraVez) {
      await db.eventos.add({
        id: crypto.randomUUID(),
        retiroId: r.id,
        tipo: 'sincronizado',
        detalle: fotos.length ? `Recibido con ${fotos.length} foto${fotos.length > 1 ? 's' : ''}` : 'Recibido',
        autor: 'Servidor',
        en: res.data.recibido_en,
        sync: 'ok'
      })
    }
  } catch (e) {
    await db.retiros.update(r.id, { sync: 'error', error: (e as Error).message })
    throw e
  }
}

async function subirEventos() {
  if (!supabase) return
  const pendientes = await db.eventos.where('sync').equals('pendiente').toArray()
  if (!pendientes.length) return
  // solo los de retiros que ya existen en el servidor
  const listos: Evento[] = []
  for (const e of pendientes) {
    const r = await db.retiros.get(e.retiroId)
    if (r?.sync === 'ok') listos.push(e)
  }
  if (!listos.length) return
  const res = await supabase.from('eventos').upsert(listos.map(aFilaEvento))
  if (res.error) throw res.error
  await db.eventos.bulkUpdate(listos.map((e) => ({ key: e.id, changes: { sync: 'ok' as SyncEstado } })))
}

/* ---------- Bajada (para el supervisor en otro equipo) ---------- */

export async function bajarCatalogo(desde: string, hasta: string) {
  if (!supabase || !estado.sesion) return
  const [p, pa] = await Promise.all([
    supabase.from('puntos').select('id,nombre,direccion,comuna,materiales').eq('activo', true),
    supabase.from('paradas').select('id,fecha,punto_id,orden,operador,camion').gte('fecha', desde).lte('fecha', hasta)
  ])
  if (p.data) await db.puntos.bulkPut(p.data.map((x) => ({ ...x, materiales: x.materiales ?? [] })))
  if (pa.data)
    await db.paradas.bulkPut(
      pa.data.map((x) => ({ id: x.id, fecha: x.fecha, puntoId: x.punto_id, orden: x.orden, operador: x.operador, camion: x.camion }))
    )
}

export async function bajarRetiros(desdeIso: string, hastaIso: string) {
  if (!supabase || !estado.sesion || !navigator.onLine) return
  const r = await supabase.from('retiros').select('*').gte('capturado_en', desdeIso).lt('capturado_en', hastaIso)
  if (r.error || !r.data) return
  const ids = r.data.map((x) => x.id)
  const locales = new Map((await db.retiros.bulkGet(ids)).filter(Boolean).map((x) => [x!.id, x!]))
  // nunca pisar un cambio local que aún no sube
  const nuevos = r.data.map(deFilaRetiro).filter((x) => {
    const l = locales.get(x.id)
    return !l || l.sync === 'ok'
  })
  await db.retiros.bulkPut(nuevos)
  if (!ids.length) return
  const [f, ev] = await Promise.all([
    supabase.from('fotos').select('id,retiro_id,path,hash,tomada_en').in('retiro_id', ids),
    supabase.from('eventos').select('*').in('retiro_id', ids)
  ])
  if (f.data) {
    for (const x of f.data) {
      const l = await db.fotos.get(x.id)
      if (!l) await db.fotos.put({ id: x.id, retiroId: x.retiro_id, path: x.path, hash: x.hash, tomadaEn: x.tomada_en, sync: 'ok' })
    }
  }
  if (ev.data)
    await db.eventos.bulkPut(
      ev.data.map((x) => ({
        id: x.id, retiroId: x.retiro_id, tipo: x.tipo, detalle: x.detalle, autor: x.autor, en: x.en,
        antes: x.antes ?? undefined, despues: x.despues ?? undefined, sync: 'ok' as SyncEstado
      }))
    )
}

/** URL para mostrar una foto que no está en este equipo. */
export async function urlFoto(path: string): Promise<string | undefined> {
  if (!supabase) return
  const r = await supabase.storage.from(BUCKET_FOTOS).createSignedUrl(path, 3600)
  return r.data?.signedUrl
}

/* ---------- Ciclo ---------- */

let enCurso: Promise<void> | null = null

export function sincronizar(): Promise<void> {
  if (enCurso) return enCurso
  enCurso = (async () => {
    set({ enLinea: navigator.onLine, ultimoIntento: new Date().toISOString() })
    if (!supabase || !navigator.onLine) return
    const { data } = await supabase.auth.getSession()
    set({ sesion: !!data.session })
    if (!data.session) {
      set({ error: 'Inicia sesión para sincronizar' })
      return
    }
    set({ sincronizando: true, error: undefined })
    try {
      const cola = await db.retiros.where('sync').anyOf('pendiente', 'error', 'subiendo').sortBy('capturadoEn')
      for (const r of cola) await subirRetiro(r)
      await subirEventos()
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
  supabase?.auth.onAuthStateChange((_e, s) => {
    set({ sesion: !!s })
    if (s) void sincronizar()
  })
  setInterval(() => void sincronizar(), 60_000)
  void sincronizar()
}
