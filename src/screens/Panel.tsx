import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Tarea } from '../lib/db'
import { aMin, deISO, diaCorto, fechaLarga, hoyISO, nombreRelativo, sumarDias } from '../lib/fecha'
import { Icono, iniciales } from '../ui'

const DIAS_GRAFICO = 14

export default function Panel() {
  const hoy = hoyISO()
  const ayer = sumarDias(hoy, -1)
  const hace7 = sumarDias(hoy, -6)
  const desde = sumarDias(hoy, -(DIAS_GRAFICO - 1))

  const personas = useLiveQuery(() => db.personas.where('rol').equals('supervisor').sortBy('nombre'), [], [])
  const tareas = useLiveQuery(() => db.tareas.where('fecha').between(desde, hoy, true, true).filter((t) => !t.borrada).toArray(), [desde, hoy], [])

  const [elegido, setElegido] = useState<string>()
  const [diaVista, setDiaVista] = useState(hoy)
  const [busca, setBusca] = useState('')

  const porPersona = useMemo(() => {
    const m = new Map<string, Tarea[]>()
    for (const t of tareas) {
      const l = m.get(t.supervisorId)
      if (l) l.push(t)
      else m.set(t.supervisorId, [t])
    }
    return m
  }, [tareas])

  const filas = useMemo(
    () =>
      personas.map((p) => {
        const lista = porPersona.get(p.id) ?? []
        const deHoy = lista.filter((t) => t.fecha === hoy)
        const ultima = deHoy.reduce<string | null>((m, t) => (!m || t.hasta > m ? t.hasta : m), null)
        return {
          p,
          hoy: deHoy.length,
          ayer: lista.filter((t) => t.fecha === ayer).length,
          semana: lista.filter((t) => t.fecha >= hace7).length,
          ultima
        }
      }),
    [personas, porPersona, hoy, ayer, hace7]
  )

  const visibles = filas.filter((f) => f.p.nombre.toLowerCase().includes(busca.trim().toLowerCase()))
  const total = (fn: (t: Tarea) => boolean) => tareas.filter(fn).length
  const sinTareas = filas.filter((f) => f.hoy === 0)

  const porDia = useMemo(() => {
    const dias = Array.from({ length: DIAS_GRAFICO }, (_, i) => sumarDias(desde, i))
    return dias.map((d) => ({ fecha: d, n: tareas.filter((t) => t.fecha === d).length }))
  }, [tareas, desde])
  const maximo = Math.max(1, ...porDia.map((d) => d.n))

  const seleccion = filas.find((f) => f.p.id === elegido) ?? filas[0]
  const tareasVista = (seleccion ? porPersona.get(seleccion.p.id) ?? [] : [])
    .filter((t) => t.fecha === diaVista)
    .sort((a, b) => aMin(a.desde) - aMin(b.desde))

  // en pantallas angostas el detalle queda abajo: se baja hasta él
  function elegir(id: string) {
    setElegido(id)
    if (window.innerWidth <= 1100) requestAnimationFrame(() => document.querySelector('.panel-lado')?.scrollIntoView({ behavior: 'smooth' }))
  }

  const ultimos7 = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, -i))

  return (
    <div className="panel">
      <section className="panel-principal">
        <div className="panel-titulo">
          <h1>Equipo</h1>
          <span className="tenue">
            {fechaLarga(hoy)} · {personas.length} supervisores
          </span>
        </div>

        <div className="kpis">
          <Kpi etiqueta="Tareas hoy" valor={total((t) => t.fecha === hoy)} />
          <Kpi etiqueta="Ayer" valor={total((t) => t.fecha === ayer)} />
          <Kpi etiqueta="Últimos 7 días" valor={total((t) => t.fecha >= hace7)} />
          <Kpi
            etiqueta="Sin tareas hoy"
            valor={sinTareas.length}
            alerta={sinTareas.length > 0}
            detalle={sinTareas.length ? sinTareas.map((f) => f.p.nombre.split(' ')[0]).join(', ') : 'Todos anotaron algo'}
          />
        </div>

        <div className="tarjeta tabla-marco">
          <div className="tabla-cabeza">
            <h2 className="seccion sin-margen">Por supervisor</h2>
            <label className="buscador">
              <Icono n="buscar" t={16} />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar supervisor" />
            </label>
          </div>
          <table className="tabla">
            <thead>
              <tr>
                <th scope="col">Supervisor</th>
                <th scope="col" className="num">
                  Hoy
                </th>
                <th scope="col" className="num">
                  Ayer
                </th>
                <th scope="col" className="num">
                  7 días
                </th>
                <th scope="col" className="num">
                  Última hoy
                </th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr
                  key={f.p.id}
                  className={seleccion?.p.id === f.p.id ? 'activa' : ''}
                  onClick={() => elegir(f.p.id)}
                  tabIndex={0}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), elegir(f.p.id))}
                  aria-selected={seleccion?.p.id === f.p.id}
                >
                  <th scope="row">
                    <span className="celda-persona">
                      <span className="avatar chico">{iniciales(f.p.nombre)}</span>
                      {f.p.nombre}
                    </span>
                  </th>
                  <td className={f.hoy === 0 ? 'num cero' : 'num fuerte'}>{f.hoy}</td>
                  <td className="num">{f.ayer}</td>
                  <td className="num">{f.semana}</td>
                  <td className="num tenue">{f.ultima ?? '—'}</td>
                </tr>
              ))}
              {!visibles.length && (
                <tr>
                  <td colSpan={5} className="tenue centro">
                    {personas.length ? 'Nadie coincide con la búsqueda.' : 'Aún no hay supervisores.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="tarjeta grafico">
          <h2 className="seccion sin-margen">Tareas por día · últimas dos semanas</h2>
          <div className="barras" role="img" aria-label={`Tareas por día: ${porDia.map((d) => `${fechaLarga(d.fecha)} ${d.n}`).join('; ')}`}>
            {porDia.map((d) => (
              <div key={d.fecha} className={d.fecha === hoy ? 'barra-col hoy' : 'barra-col'}>
                <div className="barra-area">
                  <div className="barra-valor" style={{ height: `${(d.n / maximo) * 100}%` }} />
                  <span className="barra-tip">
                    {nombreRelativo(d.fecha) === 'Hoy' || nombreRelativo(d.fecha) === 'Ayer' ? nombreRelativo(d.fecha) : fechaLarga(d.fecha)}
                    <strong>{d.n} tareas</strong>
                  </span>
                </div>
                <span className="barra-eje">
                  {diaCorto(d.fecha)}
                  <br />
                  {deISO(d.fecha).getDate()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <aside className="panel-lado" aria-label="Tareas del supervisor">
        {seleccion ? (
          <>
            <div className="lado-cabeza">
              <span className="avatar grande">{iniciales(seleccion.p.nombre)}</span>
              <div>
                <h2>{seleccion.p.nombre}</h2>
                <span className="tenue">
                  {tareasVista.length} {tareasVista.length === 1 ? 'tarea' : 'tareas'} · {fechaLarga(diaVista)}
                </span>
              </div>
            </div>
            <div className="chips dias" role="group" aria-label="Día">
              {ultimos7.map((d) => (
                <button key={d} type="button" className={diaVista === d ? 'chip activo' : 'chip'} aria-pressed={diaVista === d} onClick={() => setDiaVista(d)}>
                  {d === hoy ? 'Hoy' : d === ayer ? 'Ayer' : `${diaCorto(d)} ${deISO(d).getDate()}`}
                </button>
              ))}
            </div>
            {tareasVista.length ? (
              <ol className="historia">
                {tareasVista.map((t) => (
                  <li key={t.id}>
                    <span className="historia-hora">
                      {t.desde}
                      <br />
                      <span className="tenue">{t.hasta}</span>
                    </span>
                    <div className="historia-cuerpo">
                      <strong>{t.titulo}</strong>
                      {t.nota && <p>{t.nota}</p>}
                      {Math.abs(new Date(t.editadaEn).getTime() - new Date(t.creadaEn).getTime()) > 60_000 && <span className="editada">Editada</span>}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="lado-vacio">No anotó tareas {diaVista === hoy ? 'hoy' : diaVista === ayer ? 'ayer' : 'este día'}.</p>
            )}
          </>
        ) : (
          <p className="lado-vacio">Elige un supervisor para leer lo que anotó.</p>
        )}
      </aside>
    </div>
  )
}

function Kpi({ etiqueta, valor, alerta, detalle }: { etiqueta: string; valor: number; alerta?: boolean; detalle?: string }) {
  return (
    <div className={alerta ? 'kpi alerta' : 'kpi'}>
      <span className="kpi-etiqueta">{etiqueta}</span>
      <span className="kpi-valor">{valor}</span>
      {detalle && <span className="kpi-detalle">{detalle}</span>}
    </div>
  )
}
