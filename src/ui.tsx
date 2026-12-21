import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './lib/db'
import { leerSync, suscribirSync } from './lib/sync'

/* ---------- Íconos (trazo, heredan el color del texto) ---------- */

const rutas = {
  atras: 'M15 6l-6 6 6 6',
  sigue: 'M9 6l6 6-6 6',
  mas: 'M12 5v14 M5 12h14',
  x: 'M6 6l12 12 M18 6 6 18',
  nube: 'M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z M12 11v5 M9.5 13.5 12 11l2.5 2.5',
  salir: 'M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M21 21l-5-5',
  lapiz: 'M4 20h4L19 9l-4-4L4 16z',
  check: 'M5 12l5 5L20 7'
} as const

export type NombreIcono = keyof typeof rutas

export function Icono({ n, t = 20, g = 2 }: { n: NombreIcono; t?: number; g?: number }) {
  return (
    <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={g} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={rutas[n]} />
    </svg>
  )
}

/* ---------- Estado de sincronización ---------- */

export function PildoraSync() {
  const e = useSyncExternalStore(suscribirSync, leerSync)
  const pendientes = useLiveQuery(() => db.tareas.where('sync').anyOf('pendiente', 'error').count(), [], 0)
  let clase = 'pildora ok'
  let texto = 'Al día'
  if (!e.conServidor) {
    clase = 'pildora neutra'
    texto = 'Modo demo'
  } else if (!e.enLinea) {
    clase = 'pildora aviso'
    texto = pendientes ? `Sin señal · ${pendientes} por subir` : 'Sin señal'
  } else if (e.sincronizando) {
    texto = 'Sincronizando…'
  } else if (e.error) {
    clase = 'pildora aviso'
    texto = pendientes ? `${pendientes} por subir` : 'Sin sincronizar'
  } else if (pendientes) {
    clase = 'pildora aviso'
    texto = `${pendientes} por subir`
  }
  return (
    <span className={clase} role="status" title={e.error}>
      <span className={e.sincronizando ? 'punto girando' : 'punto'} />
      {texto}
    </span>
  )
}

/* ---------- Hoja inferior (en escritorio, diálogo centrado) ---------- */

export function Hoja({ abierta, alCerrar, titulo, children }: { abierta: boolean; alCerrar: () => void; titulo: string; children: ReactNode }) {
  useEffect(() => {
    if (!abierta) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [abierta, alCerrar])
  if (!abierta) return null
  return (
    <div className="velo" onClick={alCerrar}>
      <div className="hoja" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div className="hoja-asa" />
        <div className="hoja-cabeza">
          <h2 className="hoja-titulo">{titulo}</h2>
          <button type="button" className="boton-icono" aria-label="Cerrar" onClick={alCerrar}>
            <Icono n="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/* ---------- Aviso breve con acción opcional (ej. Deshacer) ---------- */

export interface Aviso {
  texto: string
  accion?: { etiqueta: string; hacer: () => void }
}

export function useAviso() {
  const [aviso, setAviso] = useState<(Aviso & { n: number }) | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const mostrar = (a: Aviso) => {
    window.clearTimeout(timer.current)
    setAviso({ ...a, n: Date.now() })
    timer.current = window.setTimeout(() => setAviso(null), a.accion ? 5000 : 2200)
  }
  const nodo = aviso && (
    <div className="aviso" role="status" key={aviso.n}>
      <span>{aviso.texto}</span>
      {aviso.accion && (
        <button
          type="button"
          onClick={() => {
            aviso.accion!.hacer()
            setAviso(null)
          }}
        >
          {aviso.accion.etiqueta}
        </button>
      )}
    </div>
  )
  return { mostrar, nodo }
}

export function vibrar(ms = 20) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* sin vibración */
  }
}

export const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
