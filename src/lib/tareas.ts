import { db, uid, type Persona, type Tarea } from './db'
import { supabase } from './supabase'
import { sincronizar } from './sync'

/** En modo demo nada sube: el cambio queda marcado como local. */
const porSubir = () => (supabase ? 'pendiente' : 'local') as Tarea['sync']

export interface DatosTarea {
  titulo: string
  desde: string
  hasta: string
  nota: string
}

const limpiar = (d: DatosTarea): DatosTarea => ({
  titulo: d.titulo.trim().replace(/\s+/g, ' '),
  desde: d.desde,
  hasta: d.hasta < d.desde ? d.desde : d.hasta,
  nota: d.nota.trim()
})

export async function crearTarea(p: Persona, fecha: string, d: DatosTarea) {
  const ahora = new Date().toISOString()
  const t: Tarea = { id: uid(), supervisorId: p.id, fecha, ...limpiar(d), creadaEn: ahora, editadaEn: ahora, borrada: 0, sync: porSubir() }
  await db.tareas.add(t)
  void sincronizar()
  return t
}

export async function editarTarea(id: string, d: DatosTarea) {
  await db.tareas.update(id, { ...limpiar(d), editadaEn: new Date().toISOString(), sync: porSubir(), error: undefined })
  void sincronizar()
}

export async function borrarTarea(id: string, borrada: 0 | 1 = 1) {
  await db.tareas.update(id, { borrada, editadaEn: new Date().toISOString(), sync: porSubir(), error: undefined })
  void sincronizar()
}
