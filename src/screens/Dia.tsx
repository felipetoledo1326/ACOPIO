import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Persona, type Tarea } from '../lib/db'
import { aMin, ahoraRedondeado, deMin, fechaLarga, hoyISO, minutosAhora, nombreRelativo, sumarDias } from '../lib/fecha'
import { borrarTarea, crearTarea, editarTarea, type DatosTarea } from '../lib/tareas'
import { Hoja, Icono, useAviso, vibrar } from '../ui'

/** La grilla va de 06:00 a 22:00; cada hora mide HH píxeles. */
const H0 = 6
const H1 = 22
const HH = 64
const MIN_ALTO = 30

interface Bloque {
  t: Tarea
  top: number
  alto: number
  carril: number
  carriles: number
}

/** Ubica las tareas en la grilla; las que se cruzan se reparten el ancho. */
function distribuir(tareas: Tarea[]): Bloque[] {
  const orden = [...tareas].sort((a, b) => aMin(a.desde) - aMin(b.desde) || aMin(b.hasta) - aMin(a.hasta))
  const bloques: Bloque[] = []
  let grupo: Bloque[] = []
  let finGrupo = -1
  let finCarriles: number[] = []
  const cerrar = () => {
    const n = finCarriles.length
    grupo.forEach((b) => (b.carriles = n))
    grupo = []
    finCarriles = []
  }
  for (const t of orden) {
    const ini = aMin(t.desde)
    const top = ((ini - H0 * 60) / 60) * HH
    const alto = Math.max(MIN_ALTO, ((aMin(t.hasta) - ini) / 60) * HH)
    const fin = ini + (alto / HH) * 60 // el fin visual, que considera el alto mínimo
    if (ini >= finGrupo) cerrar()
    let carril = finCarriles.findIndex((f) => f <= ini)
    if (carril === -1) carril = finCarriles.push(fin) - 1
    else finCarriles[carril] = fin
    finGrupo = Math.max(finGrupo, fin)
    const b = { t, top, alto, carril, carriles: 1 }
    grupo.push(b)
    bloques.push(b)
  }
  cerrar()
  return bloques
}

const vacio = (desde: string): DatosTarea => ({ titulo: '', desde, hasta: deMin(aMin(desde) + 60), nota: '' })

export default function Dia({ persona }: { persona: Persona }) {
  const [fecha, setFecha] = useState(hoyISO)
  const [hoja, setHoja] = useState<{ id?: string; datos: DatosTarea } | null>(null)
  const [nueva, setNueva] = useState<string>()
  const [ahora, setAhora] = useState(minutosAhora)
  const scroll = useRef<HTMLDivElement>(null)
  const { mostrar, nodo: aviso } = useAviso()

  const tareas = useLiveQuery(
    () => db.tareas.where('[supervisorId+fecha]').equals([persona.id, fecha]).filter((t) => !t.borrada).toArray(),
    [persona.id, fecha]
  )
  const bloques = useMemo(() => distribuir(tareas ?? []), [tareas])
  const esHoy = fecha === hoyISO()

  // la línea de "ahora" avanza sola
  useEffect(() => {
    const i = window.setInterval(() => setAhora(minutosAhora()), 30_000)
    return () => window.clearInterval(i)
  }, [])

  // al cambiar de día, mostrar la hora útil: la actual si es hoy, si no la primera tarea
  const listo = tareas !== undefined
  useLayoutEffect(() => {
    if (!listo || !scroll.current) return
    const primera = tareas?.length ? Math.min(...tareas.map((t) => aMin(t.desde))) : 8 * 60
    const objetivo = (esHoy ? Math.min(ahora - 90, primera) : primera) - 20
    scroll.current.scrollTop = Math.max(0, ((objetivo - H0 * 60) / 60) * HH)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha, listo])

  function abrirNueva(desde: string) {
    vibrar(10)
    setHoja({ datos: vacio(desde) })
  }

  function tocarGrilla(e: React.MouseEvent<HTMLDivElement>) {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top
    const min = H0 * 60 + Math.floor(((y / HH) * 60) / 15) * 15
    abrirNueva(deMin(Math.min(min, H1 * 60 - 60)))
  }

  async function guardar(d: DatosTarea) {
    if (!hoja) return
    if (hoja.id) {
      await editarTarea(hoja.id, d)
      mostrar({ texto: 'Cambios guardados' })
    } else {
      const t = await crearTarea(persona, fecha, d)
      setNueva(t.id)
      mostrar({ texto: 'Tarea agregada' })
    }
    vibrar(25)
    setHoja(null)
  }

  async function eliminar() {
    if (!hoja?.id) return
    const id = hoja.id
    await borrarTarea(id)
    setHoja(null)
    vibrar(25)
    mostrar({ texto: 'Tarea borrada', accion: { etiqueta: 'Deshacer', hacer: () => void borrarTarea(id, 0) } })
  }

  const n = tareas?.length ?? 0

  return (
    <div className="dia">
      <div className="dia-cabeza">
        <button type="button" className="boton-icono borde" aria-label="Día anterior" onClick={() => setFecha(sumarDias(fecha, -1))}>
          <Icono n="atras" />
        </button>
        <div className="dia-fecha">
          <h1>{nombreRelativo(fecha)}</h1>
          <span>{fechaLarga(fecha)}</span>
        </div>
        <button type="button" className="boton-icono borde" aria-label="Día siguiente" onClick={() => setFecha(sumarDias(fecha, 1))}>
          <Icono n="sigue" />
        </button>
      </div>
      <div className="dia-resumen">
        <span>
          <strong>{n}</strong> {n === 1 ? 'tarea' : 'tareas'}
        </span>
        {esHoy ? (
          <span className="tenue">Toca una hora para agregar</span>
        ) : (
          <button type="button" className="enlace" onClick={() => setFecha(hoyISO())}>
            Volver a hoy
          </button>
        )}
      </div>

      <div className="grilla-marco" ref={scroll}>
        <div className="grilla" style={{ height: (H1 - H0) * HH }} onClick={tocarGrilla}>
          {Array.from({ length: H1 - H0 }, (_, i) => (
            <div key={i} className="hora" style={{ top: i * HH, height: HH }}>
              <span>{deMin((H0 + i) * 60)}</span>
            </div>
          ))}
          {listo && n === 0 && (
            <p className="grilla-vacia" style={{ top: ((esHoy ? Math.max(ahora + 20, 8 * 60) : 9 * 60) / 60 - H0) * HH }}>
              {esHoy ? 'Aún no anotas nada hoy.' : 'Sin tareas este día.'}
              <br />
              Toca una hora o el botón +
            </p>
          )}
          {bloques.map(({ t, top, alto, carril, carriles }) => (
            <button
              key={t.id}
              type="button"
              className={`bloque ${alto < 46 ? 'corto' : alto < 72 ? 'medio' : ''} ${t.id === nueva ? 'nuevo' : ''}`}
              style={{
                top: top + 1,
                height: alto - 3,
                left: `calc(56px + (100% - 64px) * ${carril / carriles})`,
                width: `calc((100% - 64px) / ${carriles} - 4px)`
              }}
              onClick={(e) => {
                e.stopPropagation()
                setHoja({ id: t.id, datos: { titulo: t.titulo, desde: t.desde, hasta: t.hasta, nota: t.nota } })
              }}
            >
              <strong>{t.titulo}</strong>
              <span>
                {t.desde}–{t.hasta}
                {t.nota && alto >= 46 ? ` · ${t.nota}` : ''}
              </span>
              {(t.sync === 'pendiente' || t.sync === 'error') && (
                <i className="bloque-sync" title="Guardada en el teléfono, falta subirla">
                  <Icono n="nube" t={14} />
                </i>
              )}
            </button>
          ))}
          {esHoy && ahora >= H0 * 60 && ahora <= H1 * 60 && <div className="ahora" style={{ top: ((ahora - H0 * 60) / 60) * HH }} aria-hidden="true" />}
        </div>
      </div>

      <button type="button" className="fab" aria-label="Agregar tarea" onClick={() => abrirNueva(esHoy ? ahoraRedondeado() : '09:00')}>
        <Icono n="mas" t={28} g={2.4} />
      </button>

      <Hoja abierta={!!hoja} alCerrar={() => setHoja(null)} titulo={hoja?.id ? 'Editar tarea' : 'Nueva tarea'}>
        {hoja && <Formulario key={hoja.id ?? 'nueva'} inicial={hoja.datos} editando={!!hoja.id} alGuardar={guardar} alBorrar={eliminar} />}
      </Hoja>
      {aviso}
    </div>
  )
}

const DURACIONES = [
  { min: 15, etiqueta: '15 min' },
  { min: 30, etiqueta: '30 min' },
  { min: 60, etiqueta: '1 h' },
  { min: 120, etiqueta: '2 h' }
]

function Formulario({
  inicial,
  editando,
  alGuardar,
  alBorrar
}: {
  inicial: DatosTarea
  editando: boolean
  alGuardar: (d: DatosTarea) => void
  alBorrar: () => void
}) {
  const [d, setD] = useState(inicial)
  const [confirmar, setConfirmar] = useState(false)
  const cambiar = (p: Partial<DatosTarea>) => setD((x) => ({ ...x, ...p }))
  const duracion = aMin(d.hasta) - aMin(d.desde)
  const horasMal = duracion < 0
  const puede = d.titulo.trim().length > 0 && !horasMal

  return (
    <form
      className="formulario"
      onSubmit={(e) => {
        e.preventDefault()
        if (puede) alGuardar(d)
      }}
    >
      <label className="grupo">
        <span className="leyenda">Qué hiciste</span>
        <input
          className="campo"
          value={d.titulo}
          onChange={(e) => cambiar({ titulo: e.target.value })}
          placeholder="Ej: Revisión de bodega con el encargado"
          autoFocus={!editando}
          enterKeyHint="done"
          maxLength={140}
        />
      </label>
      <div className="dos-columnas">
        <label className="grupo">
          <span className="leyenda">Desde</span>
          <input
            className="campo"
            type="time"
            step={300}
            value={d.desde}
            onChange={(e) => e.target.value && cambiar({ desde: e.target.value, hasta: deMin(aMin(e.target.value) + Math.max(duracion, 15)) })}
          />
        </label>
        <label className="grupo">
          <span className="leyenda">Hasta</span>
          <input className="campo" type="time" step={300} value={d.hasta} onChange={(e) => e.target.value && cambiar({ hasta: e.target.value })} aria-invalid={horasMal} />
        </label>
      </div>
      <div className="chips" role="group" aria-label="Duración">
        {DURACIONES.map((x) => (
          <button key={x.min} type="button" className={duracion === x.min ? 'chip activo' : 'chip'} aria-pressed={duracion === x.min} onClick={() => cambiar({ hasta: deMin(aMin(d.desde) + x.min) })}>
            {x.etiqueta}
          </button>
        ))}
      </div>
      {horasMal && (
        <p className="error" role="alert">
          La hora de término es anterior a la de inicio.
        </p>
      )}
      <label className="grupo">
        <span className="leyenda">
          Nota <span className="tenue">(opcional)</span>
        </span>
        <textarea className="campo area" rows={2} value={d.nota} onChange={(e) => cambiar({ nota: e.target.value })} placeholder="Algún detalle que quieras dejar" maxLength={500} />
      </label>
      <div className="fila-botones">
        {editando &&
          (confirmar ? (
            <button type="button" className="boton peligro" onClick={alBorrar}>
              Sí, borrar
            </button>
          ) : (
            <button type="button" className="boton secundario rojo" onClick={() => setConfirmar(true)}>
              Borrar
            </button>
          ))}
        <button type="submit" className="boton primario grande" disabled={!puede}>
          {editando ? 'Guardar cambios' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}
