const dos = (n: number) => String(n).padStart(2, '0')

/** Fecha local del equipo como YYYY-MM-DD. */
export const aISO = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
export const hoyISO = () => aISO(new Date())

export function deISO(iso: string) {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d)
}

export function sumarDias(iso: string, n: number) {
  const d = deISO(iso)
  d.setDate(d.getDate() + n)
  return aISO(d)
}

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "Lunes 21 de diciembre" */
export function fechaLarga(iso: string) {
  const d = deISO(iso)
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`
}

/** "Hoy", "Ayer", "Mañana" o el día de la semana. */
export function nombreRelativo(iso: string) {
  const h = hoyISO()
  if (iso === h) return 'Hoy'
  if (iso === sumarDias(h, -1)) return 'Ayer'
  if (iso === sumarDias(h, 1)) return 'Mañana'
  return DIAS[deISO(iso).getDay()]
}

export const diaCorto = (iso: string) => ['D', 'L', 'M', 'M', 'J', 'V', 'S'][deISO(iso).getDay()]

/** "HH:MM" → minutos desde medianoche. */
export const aMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + (m || 0)
}
export const deMin = (min: number) => {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)))
  return `${dos(Math.floor(m / 60))}:${dos(m % 60)}`
}

/** Hora actual redondeada hacia abajo a 15 minutos. */
export function ahoraRedondeado() {
  const d = new Date()
  return deMin(d.getHours() * 60 + Math.floor(d.getMinutes() / 15) * 15)
}

export const minutosAhora = () => {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

/** "hace 5 min", "hace 2 h", "14:30" */
export function haceCuanto(isoFechaHora: string) {
  const ms = Date.now() - new Date(isoFechaHora).getTime()
  const min = Math.round(ms / 60000)
  if (min < 1) return 'recién'
  if (min < 60) return `hace ${min} min`
  if (min < 60 * 12) return `hace ${Math.round(min / 60)} h`
  const d = new Date(isoFechaHora)
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)} ${dos(d.getHours())}:${dos(d.getMinutes())}`
}
