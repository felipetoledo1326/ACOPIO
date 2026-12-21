import { db, getAjuste, setAjuste, type Persona, type Tarea } from './db'
import { deMin, hoyISO, minutosAhora, sumarDias, deISO } from './fecha'

/** Personas de ejemplo para el modo demo. */
export const PERSONAS_DEMO: Persona[] = [
  { id: 'demo-camila', nombre: 'Camila Muñoz', rol: 'supervisor' },
  { id: 'demo-pedro', nombre: 'Pedro Díaz', rol: 'supervisor' },
  { id: 'demo-rodrigo', nombre: 'Rodrigo Soto', rol: 'supervisor' },
  { id: 'demo-andrea', nombre: 'Andrea Fuentes', rol: 'supervisor' },
  { id: 'demo-valentina', nombre: 'Valentina Rojas', rol: 'supervisor' },
  { id: 'demo-jorge', nombre: 'Jorge Tapia', rol: 'supervisor' },
  { id: 'demo-jefa', nombre: 'Marcela Vergara', rol: 'jefe' }
]

const TITULOS = [
  'Revisión de turnos con encargados',
  'Visita a bodega norte',
  'Reunión con administración',
  'Llamada con cliente',
  'Inspección de instalaciones',
  'Capacitación a personal nuevo',
  'Revisión de informe semanal',
  'Coordinación con mantención',
  'Control de asistencia',
  'Respuesta a reclamo de cliente',
  'Revisión de stock de insumos',
  'Recorrido por sector sur',
  'Entrega de materiales a cuadrilla',
  'Reunión de seguridad'
]
const NOTAS = ['', '', '', 'Todo en orden.', 'Quedó pendiente la firma del acta.', 'Avisé a mantención por portón que no cierra.', 'Faltaron dos personas, se reorganizó el turno.']

/** Generador pseudoaleatorio con semilla: los mismos datos cada vez que se cargan en un mismo día. */
function azar(semilla: number) {
  let s = semilla >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function tareasDe(p: Persona, fecha: string, cuantas: number, r: () => number, limite = 24 * 60): Tarea[] {
  const out: Tarea[] = []
  let min = 8 * 60 + Math.floor(r() * 3) * 15
  for (let i = 0; i < cuantas; i++) {
    const dur = 30 + Math.floor(r() * 5) * 15
    if (min + dur > Math.min(limite, 19 * 60)) break
    const iso = `${fecha}T${deMin(min + dur)}:00`
    out.push({
      id: `demo-${p.id}-${fecha}-${i}`,
      supervisorId: p.id,
      fecha,
      desde: deMin(min),
      hasta: deMin(min + dur),
      titulo: TITULOS[Math.floor(r() * TITULOS.length)],
      nota: NOTAS[Math.floor(r() * NOTAS.length)],
      creadaEn: new Date(iso).toISOString(),
      editadaEn: new Date(iso).toISOString(),
      borrada: 0,
      sync: 'local'
    })
    min += dur + 15 + Math.floor(r() * 3) * 15
  }
  return out
}

/** Carga (o renueva cada día) los datos de ejemplo. No toca lo que el usuario anotó. */
export async function cargarEjemplo() {
  const hoy = hoyISO()
  if ((await getAjuste('demoFecha')) === hoy) return
  await db.transaction('rw', db.tareas, db.personas, db.ajustes, async () => {
    await db.tareas.where('id').startsWith('demo-').delete()
    await db.personas.bulkPut(PERSONAS_DEMO)
    const lista: Tarea[] = []
    PERSONAS_DEMO.filter((p) => p.rol === 'supervisor').forEach((p, k) => {
      for (let d = 13; d >= 0; d--) {
        const fecha = sumarDias(hoy, -d)
        const r = azar(Number(fecha.replaceAll('-', '')) * 7 + k * 101)
        const finDeSemana = [0, 6].includes(deISO(fecha).getDay())
        let n = finDeSemana ? 1 + Math.floor(r() * 2) : 3 + Math.floor(r() * 6)
        if (d === 0 && p.id === 'demo-jorge') n = 0 // alguien que hoy no ha anotado nada
        lista.push(...tareasDe(p, fecha, n, r, d === 0 ? minutosAhora() : undefined))
      }
    })
    await db.tareas.bulkPut(lista)
    await setAjuste('demoFecha', hoy)
  })
}
