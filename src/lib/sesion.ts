import { useSyncExternalStore } from 'react'
import { db, getAjuste, setAjuste, type Persona } from './db'
import { supabase } from './supabase'
import { fijarPersonaSync } from './sync'

/** La persona que usa este equipo. null = nadie ha entrado. */
let actual: Persona | null = null
let cargada = false
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

export async function cargarSesion() {
  const guardada = await getAjuste('persona')
  actual = guardada ? (JSON.parse(guardada) as Persona) : null
  cargada = true
  fijarPersonaSync(actual)
  avisar()
}

export async function fijarPersona(p: Persona | null) {
  actual = p
  await setAjuste('persona', p ? JSON.stringify(p) : '')
  if (p) await db.personas.put(p)
  fijarPersonaSync(p)
  avisar()
}

/** Entra con correo y clave (solo con servidor). Devuelve un mensaje de error o null. */
export async function entrarConClave(email: string, clave: string): Promise<string | null> {
  if (!supabase) return 'No hay servidor configurado.'
  const r = await supabase.auth.signInWithPassword({ email: email.trim(), password: clave })
  if (r.error || !r.data.user) return 'No pudimos entrar. Revisa el correo y la clave.'
  const p = await supabase.from('perfiles').select('id,nombre,rol').eq('id', r.data.user.id).single()
  if (p.error || !p.data) return 'Tu usuario no tiene perfil. Pide a la jefatura que te agregue.'
  await fijarPersona(p.data as Persona)
  return null
}

export async function salir() {
  await supabase?.auth.signOut()
  await fijarPersona(null)
}

const suscribir = (f: () => void) => {
  oyentes.add(f)
  return () => oyentes.delete(f)
}

export function usePersona() {
  return useSyncExternalStore(suscribir, () => actual)
}
export function useSesionCargada() {
  return useSyncExternalStore(suscribir, () => cargada)
}
