const pad = (n: number) => String(n).padStart(2, '0')

/** Fecha local en formato YYYY-MM-DD. */
export function isoDia(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function deIsoDia(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function sumarDias(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** Lunes de la semana de la fecha dada. */
export function lunes(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dia = (r.getDay() + 6) % 7
  r.setDate(r.getDate() - dia)
  return r
}

export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export function hora(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function diaLargo(d: Date): string {
  const nombres = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  return `${nombres[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`
}

export function diaCorto(iso: string): string {
  const d = new Date(iso)
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)} · ${hora(iso)}`
}

export function kg(n?: number): string {
  if (n == null) return '—'
  return `${n.toLocaleString('es-CL')} kg`
}

export function haceCuanto(iso?: string): string {
  if (!iso) return ''
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return `hace ${Math.max(s, 1)} s`
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  return `a las ${hora(iso)}`
}
