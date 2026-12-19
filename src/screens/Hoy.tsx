import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getAjuste, type Retiro } from '../lib/db'
import { DIAS_CORTOS, diaLargo, hora, isoDia, kg, lunes, sumarDias } from '../lib/fecha'
import { bajarCatalogo } from '../lib/sync'
import { Icono, PildoraSync } from '../ui'

export default function Hoy({ pendientes }: { pendientes: number }) {
  const hoyIso = isoDia()
  const [dia, setDia] = useState(hoyIso)
  const inicio = lunes(new Date())
  const semana = Array.from({ length: 6 }, (_, i) => sumarDias(inicio, i))

  useEffect(() => {
    void bajarCatalogo(isoDia(inicio), isoDia(sumarDias(inicio, 6)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const datos = useLiveQuery(async () => {
    const paradas = await db.paradas.where('fecha').equals(dia).sortBy('orden')
    const puntos = new Map((await db.puntos.toArray()).map((p) => [p.id, p]))
    const d0 = new Date(dia + 'T00:00:00')
    const retiros = await db.retiros
      .where('capturadoEn')
      .between(d0.toISOString(), sumarDias(d0, 1).toISOString())
      .toArray()
    const operador = await getAjuste('operador')
    const camion = await getAjuste('camion')
    return { paradas, puntos, retiros, operador, camion }
  }, [dia])

  if (!datos) return <div className="pantalla" />
  const { paradas, puntos, retiros, operador, camion } = datos
  const porParada = new Map<string, Retiro>()
  retiros.forEach((r) => r.paradaId && porParada.set(r.paradaId, r))
  const hechas = paradas.filter((p) => porParada.has(p.id)).length
  const totalKg = retiros.reduce((s, r) => s + (r.cantidad ?? 0), 0)
  const siguiente = dia === hoyIso ? paradas.find((p) => !porParada.has(p.id)) : undefined
  const libres = retiros.filter((r) => !r.paradaId || !paradas.some((p) => p.id === r.paradaId))
  const pct = paradas.length ? Math.round((hechas / paradas.length) * 100) : 0

  return (
    <div className="pantalla con-accion">
      <header className="cabecera">
        <div>
          <p className="sub">
            {diaLargo(new Date(dia + 'T12:00:00'))}
            {camion && ` · Camión ${camion}`}
          </p>
          <h1 className="titulo">{dia === hoyIso ? 'Hoy' : 'Ruta'}</h1>
        </div>
        <PildoraSync pendientes={pendientes} />
      </header>

      {!operador && (
        <a href="#/ajustes" className="aviso-tarjeta">
          <strong>¿Quién está registrando?</strong>
          <span>Escribe tu nombre y camión una sola vez. Se agregan solos a cada retiro.</span>
        </a>
      )}

      <div className="tira-dias" role="tablist" aria-label="Día">
        {semana.map((d, i) => {
          const iso = isoDia(d)
          return (
            <button key={iso} role="tab" aria-selected={iso === dia} className={iso === dia ? 'dia activo' : iso === hoyIso ? 'dia hoy' : 'dia'} onClick={() => setDia(iso)}>
              <span>{DIAS_CORTOS[i][0]}</span>
              <strong>{d.getDate()}</strong>
            </button>
          )
        })}
      </div>

      <div className="tarjeta progreso">
        <div className="fila-entre">
          <strong>
            {hechas} de {paradas.length} puntos
          </strong>
          <span className="tenue">{kg(totalKg)} retirados</span>
        </div>
        <div className="barra">
          <div style={{ width: `${pct}%` }} />
        </div>
      </div>

      <ol className="lista-paradas">
        {paradas.map((p, i) => {
          const punto = puntos.get(p.puntoId)
          const r = porParada.get(p.id)
          const esSig = siguiente?.id === p.id
          const clase = r ? (r.tipo === 'incidencia' ? 'parada incidencia' : 'parada hecha') : esSig ? 'parada siguiente' : 'parada'
          return (
            <li key={p.id} style={{ animationDelay: `${i * 40}ms` }}>
              <a className={clase} href={r ? `#/pendientes` : `#/registro?parada=${p.id}`}>
                <span className="marca-estado">{r ? r.tipo === 'incidencia' ? '!' : <Icono n="check" t={16} g={3} /> : null}</span>
                <span className="parada-texto">
                  {esSig && <span className="etiqueta-sig">Siguiente</span>}
                  <span className="parada-nombre">{punto?.nombre ?? 'Punto'}</span>
                  <span className="parada-detalle">
                    {r
                      ? r.tipo === 'incidencia'
                        ? `${hora(r.capturadoEn)} · ${r.incidencia}`
                        : `${hora(r.capturadoEn)} · ${r.material} ${kg(r.cantidad)}`
                      : `${punto?.direccion ?? ''} · ${punto?.materiales.join(', ') ?? ''}`}
                  </span>
                </span>
                {!r && <Icono n="sigue" />}
              </a>
            </li>
          )
        })}
      </ol>

      {paradas.length === 0 && (
        <div className="vacio">
          <Icono n="hoy" t={32} />
          <p>No hay ruta asignada este día.</p>
          <p className="tenue">Puedes registrar igual eligiendo el punto.</p>
        </div>
      )}

      {libres.length > 0 && (
        <>
          <h2 className="seccion">Fuera de ruta</h2>
          <ul className="lista-paradas">
            {libres.map((r) => (
              <li key={r.id}>
                <div className={r.tipo === 'incidencia' ? 'parada incidencia' : 'parada hecha'}>
                  <span className="marca-estado">{r.tipo === 'incidencia' ? '!' : <Icono n="check" t={16} g={3} />}</span>
                  <span className="parada-texto">
                    <span className="parada-nombre">{puntos.get(r.puntoId)?.nombre}</span>
                    <span className="parada-detalle">
                      {hora(r.capturadoEn)} · {r.tipo === 'incidencia' ? r.incidencia : `${r.material} ${kg(r.cantidad)}`}
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="accion-fija">
        <a className="boton primario grande" href={siguiente ? `#/registro?parada=${siguiente.id}` : '#/registro'}>
          <Icono n="camara" t={24} />
          Registrar retiro
        </a>
      </div>
    </div>
  )
}
