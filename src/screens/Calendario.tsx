import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Foto, type Retiro } from '../lib/db'
import { DIAS_CORTOS, MESES, diaCorto, hora, isoDia, kg, lunes, sumarDias } from '../lib/fecha'
import { MATERIALES } from '../lib/ejemplo'
import { corregir, validar } from '../lib/acciones'
import { bajarCatalogo, bajarRetiros, urlFoto } from '../lib/sync'
import { Hoja, Icono, useUrlBlob } from '../ui'

type Vista = 'dia' | 'semana' | 'mes'
const H0 = 7
const H1 = 19
const ALTO = 56

const ESTADOS: Record<Retiro['estado'], { texto: string; clase: string }> = {
  validado: { texto: 'Validado', clase: 'ev-ok' },
  por_validar: { texto: 'Por validar', clase: 'ev-pend' },
  incidencia: { texto: 'Incidencia', clase: 'ev-inc' }
}

function rango(vista: Vista, ancla: Date): [Date, Date] {
  if (vista === 'dia') {
    const d = new Date(ancla.getFullYear(), ancla.getMonth(), ancla.getDate())
    return [d, sumarDias(d, 1)]
  }
  if (vista === 'semana') {
    const l = lunes(ancla)
    return [l, sumarDias(l, 7)]
  }
  const ini = lunes(new Date(ancla.getFullYear(), ancla.getMonth(), 1))
  const fin = sumarDias(lunes(new Date(ancla.getFullYear(), ancla.getMonth() + 1, 0)), 7)
  return [ini, fin]
}

function titulo(vista: Vista, ancla: Date) {
  if (vista === 'mes') return `${MESES[ancla.getMonth()]} ${ancla.getFullYear()}`
  if (vista === 'dia') return `${DIAS_CORTOS[(ancla.getDay() + 6) % 7]} ${ancla.getDate()} de ${MESES[ancla.getMonth()]}`
  const [a, b] = rango('semana', ancla)
  const fin = sumarDias(b, -1)
  return a.getMonth() === fin.getMonth()
    ? `${a.getDate()} – ${fin.getDate()} de ${MESES[a.getMonth()]}`
    : `${a.getDate()} ${MESES[a.getMonth()].slice(0, 3)} – ${fin.getDate()} ${MESES[fin.getMonth()].slice(0, 3)}`
}

/** Reparte eventos que se topan en carriles lado a lado. */
function carriles(rs: Retiro[]) {
  const min = (r: Retiro) => {
    const d = new Date(r.capturadoEn)
    return d.getHours() * 60 + d.getMinutes()
  }
  const DURA = 48 // minutos que ocupa visualmente un evento
  const orden = [...rs].sort((a, b) => min(a) - min(b))
  const lugar = new Map<string, { carril: number; total: number }>()
  // Agrupa los que se topan entre sí; cada grupo reparte su propio ancho.
  let grupo: Retiro[] = []
  let finGrupo = -1
  const cerrar = () => {
    const fin: number[] = []
    const carril = new Map<string, number>()
    for (const r of grupo) {
      const m = min(r)
      let i = fin.findIndex((f) => f <= m)
      if (i === -1) i = fin.push(0) - 1
      fin[i] = m + DURA
      carril.set(r.id, i)
    }
    for (const r of grupo) lugar.set(r.id, { carril: carril.get(r.id)!, total: fin.length })
    grupo = []
  }
  for (const r of orden) {
    if (grupo.length && min(r) >= finGrupo) cerrar()
    grupo.push(r)
    finGrupo = Math.max(finGrupo, min(r) + DURA)
  }
  if (grupo.length) cerrar()
  return { lugar, min }
}

function FotoGrande({ f }: { f?: Foto }) {
  const local = useUrlBlob(f?.blob)
  const [remota, setRemota] = useState<string>()
  useEffect(() => {
    setRemota(undefined)
    if (f && !f.blob && f.path) void urlFoto(f.path).then(setRemota)
  }, [f])
  const src = local ?? remota
  if (!f) return <div className="foto-grande vacia">Sin foto (dato de ejemplo)</div>
  return <div className="foto-grande">{src ? <img src={src} alt="Foto de respaldo del retiro" /> : <span className="punto girando" />}</div>
}

function Detalle({ id, alCerrar }: { id: string; alCerrar: () => void }) {
  const d = useLiveQuery(async () => {
    const r = await db.retiros.get(id)
    if (!r) return null
    const [punto, fotos, eventos] = await Promise.all([
      db.puntos.get(r.puntoId),
      db.fotos.where('retiroId').equals(id).toArray(),
      db.eventos.where('retiroId').equals(id).sortBy('en')
    ])
    return { r, punto, fotos, eventos }
  }, [id])
  const [fotoSel, setFotoSel] = useState(0)
  const [editar, setEditar] = useState(false)
  const [mat, setMat] = useState<string>()
  const [cant, setCant] = useState(0)
  const [motivo, setMotivo] = useState('')

  useEffect(() => setFotoSel(0), [id])
  if (!d) return <aside className="detalle" />
  const { r, punto, fotos, eventos } = d
  const est = ESTADOS[r.estado]

  return (
    <aside className="detalle" key={id}>
      <div className="fila-entre arriba">
        <div>
          <p className="sub">{diaCorto(r.capturadoEn)}</p>
          <h2 className="detalle-titulo">{punto?.nombre ?? 'Punto'}</h2>
        </div>
        <div className="fila">
          <span className={`insignia-estado ${est.clase}`}>{est.texto}</span>
          <button type="button" className="boton-icono chico" aria-label="Cerrar detalle" onClick={alCerrar}>
            <Icono n="x" t={16} />
          </button>
        </div>
      </div>
      <FotoGrande f={fotos[fotoSel]} />
      {fotos.length > 1 && (
        <div className="fila">
          {fotos.map((f, i) => (
            <button key={f.id} type="button" className={i === fotoSel ? 'chip chico activo' : 'chip chico'} onClick={() => setFotoSel(i)}>
              Foto {i + 1}
            </button>
          ))}
        </div>
      )}
      <dl className="datos">
        {r.tipo === 'retiro' ? (
          <>
            <div><dt>Material</dt><dd>{r.material}</dd></div>
            <div><dt>Cantidad</dt><dd>{kg(r.cantidad)}</dd></div>
          </>
        ) : (
          <div className="doble"><dt>Incidencia</dt><dd>{r.incidencia}{r.nota ? ` · ${r.nota}` : ''}</dd></div>
        )}
        <div><dt>Operador</dt><dd>{r.operador || '—'}</dd></div>
        <div><dt>Camión</dt><dd>{r.camion || '—'}</dd></div>
        <div><dt>Hora en terreno</dt><dd>{hora(r.capturadoEn)}</dd></div>
        <div><dt>Recibido</dt><dd>{r.recibidoEn ? hora(r.recibidoEn) : 'aún en el teléfono'}</dd></div>
        {fotos[0] && (
          <div className="doble"><dt>Huella de la foto</dt><dd className="mono">{fotos[0].hash.slice(0, 8)}…{fotos[0].hash.slice(-6)}</dd></div>
        )}
      </dl>
      <div className="historial">
        <h3>Historial</h3>
        <ol>
          {eventos.map((e) => (
            <li key={e.id} className={`hito hito-${e.tipo}`}>
              <strong>{e.tipo === 'corregido' ? `Corregido: ${e.detalle}` : e.detalle}</strong>
              <span>
                {diaCorto(e.en)} · {e.autor}
                {e.antes && e.despues ? ` · ${e.antes.material ?? ''} ${kg(e.antes.cantidad)} → ${e.despues.material ?? ''} ${kg(e.despues.cantidad)}` : ''}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="fila-botones abajo">
        {r.tipo === 'retiro' && (
          <button
            type="button"
            className="boton secundario"
            onClick={() => {
              setMat(r.material)
              setCant(r.cantidad ?? 0)
              setMotivo('')
              setEditar(true)
            }}
          >
            <Icono n="lapiz" t={18} /> Corregir
          </button>
        )}
        <button type="button" className="boton primario" disabled={r.estado === 'validado'} onClick={() => void validar(r.id)}>
          {r.estado === 'validado' ? 'Validado' : 'Validar'}
        </button>
      </div>

      <Hoja abierta={editar} alCerrar={() => setEditar(false)} titulo="Corregir registro">
        <h2 className="hoja-titulo">Corregir registro</h2>
        <p className="tenue">La versión anterior queda guardada en el historial.</p>
        <fieldset className="grupo">
          <legend>Material</legend>
          <div className="chips">
            {MATERIALES.map((m) => (
              <button type="button" key={m} className={mat === m ? 'chip activo' : 'chip'} onClick={() => setMat(m)}>
                {m}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="grupo">
          <span className="leyenda">Cantidad (kg)</span>
          <input className="campo" inputMode="numeric" value={cant || ''} onChange={(e) => setCant(parseInt(e.target.value.replace(/\D/g, '') || '0', 10))} />
        </label>
        <label className="grupo">
          <span className="leyenda">Motivo (obligatorio)</span>
          <input className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: pesaje de planta indica 540 kg" />
        </label>
        <button
          type="button"
          className="boton primario grande"
          disabled={motivo.trim().length < 4 || !mat || cant <= 0}
          onClick={async () => {
            await corregir(r.id, { material: mat, cantidad: cant }, motivo.trim())
            setEditar(false)
          }}
        >
          Guardar corrección
        </button>
      </Hoja>
    </aside>
  )
}

export default function Calendario() {
  const [vista, setVista] = useState<Vista>('semana')
  const [ancla, setAncla] = useState(new Date())
  const [sel, setSel] = useState<string>()
  const [ini, fin] = rango(vista, ancla)

  useEffect(() => {
    void bajarCatalogo(isoDia(ini), isoDia(fin))
    void bajarRetiros(ini.toISOString(), fin.toISOString())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, ancla.toDateString()])

  const datos = useLiveQuery(async () => {
    const retiros = await db.retiros.where('capturadoEn').between(ini.toISOString(), fin.toISOString()).toArray()
    const paradas = await db.paradas.where('fecha').between(isoDia(ini), isoDia(fin), true, false).toArray()
    const puntos = new Map((await db.puntos.toArray()).map((p) => [p.id, p]))
    return { retiros, paradas, puntos }
  }, [ini.getTime(), fin.getTime()])

  function mover(n: number) {
    const d = new Date(ancla)
    if (vista === 'dia') d.setDate(d.getDate() + n)
    else if (vista === 'semana') d.setDate(d.getDate() + 7 * n)
    else d.setMonth(d.getMonth() + n)
    setAncla(d)
  }

  const retiros = datos?.retiros ?? []
  const kpi = {
    total: retiros.filter((r) => r.tipo === 'retiro').length,
    kilos: retiros.reduce((s, r) => s + (r.cantidad ?? 0), 0),
    porValidar: retiros.filter((r) => r.estado === 'por_validar').length,
    incidencias: retiros.filter((r) => r.estado === 'incidencia').length
  }
  const hoyIso = isoDia()
  const dias = vista === 'dia' ? [ini] : Array.from({ length: 7 }, (_, i) => sumarDias(ini, i))
  const horas = Array.from({ length: H1 - H0 }, (_, i) => H0 + i)

  return (
    <div className={`calendario ${sel ? 'con-detalle' : ''}`}>
      <section className="cal-principal">
        <div className="cal-barra">
          <div className="fila">
            <button type="button" className="boton-icono" aria-label="Anterior" onClick={() => mover(-1)}>
              <Icono n="atras" />
            </button>
            <h1 className="cal-titulo">{titulo(vista, ancla)}</h1>
            <button type="button" className="boton-icono" aria-label="Siguiente" onClick={() => mover(1)}>
              <Icono n="sigue" />
            </button>
            <button type="button" className="boton secundario chico" onClick={() => setAncla(new Date())}>
              Hoy
            </button>
          </div>
          <div className="segmentos chicos" role="tablist" aria-label="Vista">
            {(['dia', 'semana', 'mes'] as Vista[]).map((v) => (
              <button key={v} role="tab" aria-selected={vista === v} className={vista === v ? 'activo' : ''} onClick={() => setVista(v)}>
                {v === 'dia' ? 'Día' : v === 'semana' ? 'Semana' : 'Mes'}
              </button>
            ))}
          </div>
        </div>

        <div className="kpis">
          <div className="tarjeta"><span>Retiros</span><strong>{kpi.total}</strong></div>
          <div className="tarjeta"><span>Kilos</span><strong>{kpi.kilos.toLocaleString('es-CL')}</strong></div>
          <div className="tarjeta"><span>Por validar</span><strong className="verde">{kpi.porValidar}</strong></div>
          <div className="tarjeta"><span>Incidencias</span><strong className="ambar">{kpi.incidencias}</strong></div>
        </div>

        {vista === 'mes' ? (
          <div className="mes">
            {DIAS_CORTOS.map((d) => (
              <span key={d} className="mes-cab">{d}</span>
            ))}
            {Array.from({ length: Math.round((fin.getTime() - ini.getTime()) / 864e5) }, (_, i) => {
              const d = sumarDias(ini, i)
              const iso = isoDia(d)
              const rs = retiros.filter((r) => isoDia(new Date(r.capturadoEn)) === iso)
              const fuera = d.getMonth() !== ancla.getMonth()
              return (
                <button
                  key={iso}
                  type="button"
                  className={`mes-dia ${fuera ? 'fuera' : ''} ${iso === hoyIso ? 'hoy' : ''}`}
                  onClick={() => {
                    setAncla(d)
                    setVista('dia')
                  }}
                >
                  <span className="mes-num">{d.getDate()}</span>
                  {rs.length > 0 && (
                    <>
                      <span className="mes-kg">{kg(rs.reduce((s, r) => s + (r.cantidad ?? 0), 0))}</span>
                      <span className="mes-puntos">
                        {rs.slice(0, 8).map((r) => (
                          <i key={r.id} className={ESTADOS[r.estado].clase} />
                        ))}
                      </span>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        ) : (
          <div className="grilla-caja">
            <div className="grilla" style={{ gridTemplateColumns: `52px repeat(${dias.length}, minmax(${vista === 'dia' ? 240 : 110}px, 1fr))` }}>
              <span />
              {dias.map((d) => {
                const iso = isoDia(d)
                const prog = (datos?.paradas ?? []).filter((p) => p.fecha === iso && !retiros.some((r) => r.paradaId === p.id))
                return (
                  <div key={iso} className={iso === hoyIso ? 'col-cab hoy' : 'col-cab'}>
                    <span>{DIAS_CORTOS[(d.getDay() + 6) % 7]}</span>
                    <strong>{d.getDate()}</strong>
                    {prog.length > 0 && iso >= hoyIso && <em title={prog.map((p) => datos?.puntos.get(p.puntoId)?.nombre).join(', ')}>{prog.length} programados</em>}
                  </div>
                )
              })}
              <div className="horas">
                {horas.map((h) => (
                  <span key={h} style={{ height: ALTO }}>{String(h).padStart(2, '0')}:00</span>
                ))}
              </div>
              {dias.map((d) => {
                const iso = isoDia(d)
                const delDia = retiros.filter((r) => isoDia(new Date(r.capturadoEn)) === iso)
                const { lugar, min } = carriles(delDia)
                return (
                  <div key={iso} className={iso === hoyIso ? 'col hoy' : 'col'} style={{ height: ALTO * horas.length, backgroundSize: `100% ${ALTO}px` }}>
                    {delDia.map((r) => {
                      const top = Math.max(0, ((min(r) - H0 * 60) / 60) * ALTO)
                      const { carril, total } = lugar.get(r.id) ?? { carril: 0, total: 1 }
                      const punto = datos?.puntos.get(r.puntoId)
                      return (
                        <button
                          key={r.id}
                          type="button"
                          className={`evento ${ESTADOS[r.estado].clase} ${sel === r.id ? 'sel' : ''} ${r.sync !== 'ok' && r.sync !== 'local' ? 'sin-subir' : ''}`}
                          style={{ top, left: `calc(${(carril / total) * 100}% + 3px)`, width: `calc(${100 / total}% - 6px)` }}
                          onClick={() => setSel(r.id)}
                          title={punto?.nombre}
                        >
                          <strong>{punto?.nombre.replace(/^(Punto Limpio|Campana|Contenedor) /, '') ?? 'Punto'}</strong>
                          <span>
                            {hora(r.capturadoEn)} · {r.tipo === 'incidencia' ? r.incidencia : `${r.material} ${kg(r.cantidad)}`}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <div className="leyenda-cal">
          <span><i className="ev-ok" />Validado</span>
          <span><i className="ev-pend" />Por validar</span>
          <span><i className="ev-inc" />Incidencia</span>
        </div>
      </section>
      {sel && <Detalle id={sel} alCerrar={() => setSel(undefined)} />}
    </div>
  )
}
