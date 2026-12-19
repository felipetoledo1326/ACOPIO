import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { leerEstado, suscribir } from './lib/sync'

/* ---------- Íconos (trazo, heredan el color del texto) ---------- */

const rutas = {
  camara: 'M4 8h3l2-3h6l2 3h3v11H4z M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  check: 'M5 12l5 5L20 7',
  atras: 'M15 6l-6 6 6 6',
  sigue: 'M9 6l6 6-6 6',
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  hoy: 'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4',
  nube: 'M7 18a4 4 0 0 1-.6-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z M12 11v5 M9.5 13.5 12 11l2.5 2.5',
  sinRed: 'M2 2l20 20 M8.5 16.5a5 5 0 0 1 7 0 M5 12.9a10 10 0 0 1 5.2-2.8 M19 12.9a10 10 0 0 0-2-1.5 M12 20h.01',
  calendario: 'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M7 14h3 M7 17h3 M13 14h4',
  ajustes: 'M4 6h10 M18 6h2 M4 12h4 M12 12h8 M4 18h12 M20 18h0 M16 4v4 M10 10v4 M18 16v4',
  alerta: 'M12 3l10 18H2z M12 10v5 M12 18h.01',
  mas: 'M12 5v14 M5 12h14',
  menos: 'M5 12h14',
  x: 'M6 6l12 12 M18 6 6 18',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M21 21l-5-5',
  lapiz: 'M4 20h4L19 9l-4-4L4 16z'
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

export function useEstadoSync() {
  return useSyncExternalStore(suscribir, leerEstado)
}

export function PildoraSync({ pendientes }: { pendientes: number }) {
  const e = useEstadoSync()
  let clase = 'pildora ok'
  let texto = 'Sincronizado'
  if (!e.conServidor) {
    clase = 'pildora neutra'
    texto = pendientes ? `${pendientes} en el teléfono` : 'Modo local'
  } else if (!e.enLinea) {
    clase = 'pildora aviso'
    texto = pendientes ? `Sin señal · ${pendientes}` : 'Sin señal'
  } else if (e.sincronizando) {
    clase = 'pildora ok'
    texto = 'Subiendo…'
  } else if (pendientes) {
    clase = 'pildora aviso'
    texto = `${pendientes} por subir`
  }
  return (
    <span className={clase} role="status">
      <span className={e.sincronizando ? 'punto girando' : 'punto'} />
      {texto}
    </span>
  )
}

/* ---------- Hoja inferior (bottom sheet) ---------- */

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
        {children}
      </div>
    </div>
  )
}

/* ---------- Imagen desde un Blob guardado en el teléfono ---------- */

export function useUrlBlob(blob?: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return setUrl(undefined)
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

export function vibrar(ms = 30) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* sin vibración */
  }
}
