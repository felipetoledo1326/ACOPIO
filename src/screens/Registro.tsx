import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Retiro } from '../lib/db'
import { procesarFoto, type FotoProcesada } from '../lib/imagen'
import { guardarRetiro } from '../lib/acciones'
import { INCIDENCIAS, MATERIALES } from '../lib/ejemplo'
import { hora, kg } from '../lib/fecha'
import { ir } from '../App'
import { Hoja, Icono, PildoraSync, useEstadoSync, useUrlBlob, vibrar } from '../ui'

interface FotoTomada {
  procesada: FotoProcesada
  tomadaEn: string
}

function Miniatura({ blob, alQuitar }: { blob: Blob; alQuitar: () => void }) {
  const url = useUrlBlob(blob)
  return (
    <div className="mini">
      {url && <img src={url} alt="Foto de respaldo" />}
      <button type="button" className="mini-quitar" aria-label="Quitar foto" onClick={alQuitar}>
        <Icono n="x" t={14} g={2.5} />
      </button>
    </div>
  )
}

const RAPIDAS = [50, 100, 200, 500]

export default function Registro({ params }: { params: URLSearchParams }) {
  const paradaId = params.get('parada') ?? undefined
  const parada = useLiveQuery(() => (paradaId ? db.paradas.get(paradaId) : undefined), [paradaId])
  const puntos = useLiveQuery(() => db.puntos.orderBy('nombre').toArray(), [], [])
  const [puntoId, setPuntoId] = useState<string | undefined>(params.get('punto') ?? undefined)
  const [tipo, setTipo] = useState<'retiro' | 'incidencia'>('retiro')
  const [fotos, setFotos] = useState<FotoTomada[]>([])
  const [procesando, setProcesando] = useState(false)
  const [material, setMaterial] = useState<string>()
  const [cantidad, setCantidad] = useState(0)
  const [incidencia, setIncidencia] = useState<string>()
  const [nota, setNota] = useState('')
  const [elegirPunto, setElegirPunto] = useState(false)
  const [buscar, setBuscar] = useState('')
  const [guardado, setGuardado] = useState<Retiro>()
  const [error, setError] = useState<string>()
  const entrada = useRef<HTMLInputElement>(null)
  const sync = useEstadoSync()

  useEffect(() => {
    if (parada && !puntoId) setPuntoId(parada.puntoId)
  }, [parada, puntoId])

  const punto = puntos.find((p) => p.id === puntoId)
  const materiales = useMemo(() => {
    const propios = punto?.materiales ?? []
    return [...propios, ...MATERIALES.filter((m) => !propios.includes(m))]
  }, [punto])

  useEffect(() => {
    if (punto && !material) setMaterial(punto.materiales[0])
  }, [punto, material])

  async function alTomarFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!archivos.length) return
    setProcesando(true)
    try {
      for (const a of archivos) {
        const procesada = await procesarFoto(a)
        setFotos((f) => [...f, { procesada, tomadaEn: new Date().toISOString() }])
      }
      vibrar(15)
    } catch {
      setError('No se pudo leer la foto. Intenta de nuevo.')
    } finally {
      setProcesando(false)
    }
  }

  const listo =
    !!punto && fotos.length > 0 && (tipo === 'retiro' ? !!material && cantidad > 0 : !!incidencia)

  const falta = !punto
    ? 'Elige el punto'
    : !fotos.length
      ? 'Falta la foto de respaldo'
      : tipo === 'retiro' && !material
        ? 'Elige el material'
        : tipo === 'retiro' && cantidad <= 0
          ? 'Indica la cantidad'
          : tipo === 'incidencia' && !incidencia
            ? 'Elige qué pasó'
            : ''

  async function guardar() {
    if (!listo || !punto) return
    setError(undefined)
    try {
      const r = await guardarRetiro({ puntoId: punto.id, paradaId, tipo, material, cantidad, incidencia, nota, fotos })
      vibrar(40)
      setGuardado(r)
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message}`)
    }
  }

  function otro() {
    setGuardado(undefined)
    setFotos([])
    setCantidad(0)
    setIncidencia(undefined)
    setNota('')
    setTipo('retiro')
  }

  const filtrados = puntos.filter((p) => `${p.nombre} ${p.direccion} ${p.comuna}`.toLowerCase().includes(buscar.toLowerCase()))

  return (
    <div className="pantalla con-accion registro">
      <header className="barra-sup">
        <button type="button" className="boton-icono" aria-label="Volver" onClick={() => history.length > 1 ? history.back() : ir('hoy')}>
          <Icono n="atras" />
        </button>
        <span className="barra-titulo">{tipo === 'retiro' ? 'Nuevo retiro' : 'Incidencia'}</span>
        <PildoraSync pendientes={0} />
      </header>

      <button type="button" className="tarjeta punto-sel" onClick={() => setElegirPunto(true)}>
        <span className="icono-cuadro">
          <Icono n="pin" />
        </span>
        <span className="punto-texto">
          <strong>{punto?.nombre ?? 'Elegir punto'}</strong>
          <span className="tenue">{punto ? (parada ? `De tu ruta · ${punto.direccion}` : punto.direccion) : 'Toca para buscar'}</span>
        </span>
        <span className="enlace">Cambiar</span>
      </button>

      <div className="segmentos" role="tablist" aria-label="Tipo de registro">
        <button role="tab" aria-selected={tipo === 'retiro'} className={tipo === 'retiro' ? 'activo' : ''} onClick={() => setTipo('retiro')}>
          Retiro
        </button>
        <button role="tab" aria-selected={tipo === 'incidencia'} className={tipo === 'incidencia' ? 'activo' : ''} onClick={() => setTipo('incidencia')}>
          Incidencia
        </button>
      </div>

      <input ref={entrada} type="file" accept="image/*" capture="environment" multiple hidden onChange={alTomarFoto} />
      {fotos.length === 0 ? (
        <button type="button" className={`zona-foto ${procesando ? 'procesando' : ''}`} onClick={() => entrada.current?.click()}>
          <span className="zona-foto-icono">
            <Icono n="camara" t={34} g={1.8} />
          </span>
          <strong>{procesando ? 'Procesando…' : 'Tomar foto'}</strong>
          <span>Es el respaldo del registro</span>
        </button>
      ) : (
        <div className="fotos">
          {fotos.map((f, i) => (
            <Miniatura key={f.procesada.hash + i} blob={f.procesada.thumb} alQuitar={() => setFotos((x) => x.filter((_, j) => j !== i))} />
          ))}
          <button type="button" className="mini mini-mas" onClick={() => entrada.current?.click()} aria-label="Agregar otra foto">
            {procesando ? <span className="punto girando" /> : <Icono n="mas" />}
          </button>
        </div>
      )}

      {tipo === 'retiro' ? (
        <>
          <fieldset className="grupo">
            <legend>Material</legend>
            <div className="chips">
              {materiales.map((m) => (
                <button type="button" key={m} aria-pressed={material === m} className={material === m ? 'chip activo' : 'chip'} onClick={() => setMaterial(m)}>
                  {m}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="grupo">
            <legend>Cantidad</legend>
            <div className="paso">
              <button type="button" aria-label="Restar 10 kg" onClick={() => setCantidad((c) => Math.max(0, c - 10))}>
                <Icono n="menos" t={26} />
              </button>
              <label className="paso-valor">
                <input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={cantidad || ''}
                  placeholder="0"
                  aria-label="Kilos"
                  onChange={(e) => setCantidad(Math.max(0, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)))}
                />
                <span>kg</span>
              </label>
              <button type="button" aria-label="Sumar 10 kg" onClick={() => setCantidad((c) => c + 10)}>
                <Icono n="mas" t={26} />
              </button>
            </div>
            <div className="rapidas">
              {RAPIDAS.map((n) => (
                <button type="button" key={n} className="chip chico" onClick={() => setCantidad(n)}>
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      ) : (
        <>
          <fieldset className="grupo">
            <legend>Qué pasó</legend>
            <div className="chips dos">
              {INCIDENCIAS.map((m) => (
                <button type="button" key={m} aria-pressed={incidencia === m} className={incidencia === m ? 'chip activo aviso' : 'chip'} onClick={() => setIncidencia(m)}>
                  {m}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="grupo">
            <span className="leyenda">Nota (opcional)</span>
            <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej: portón con candado" />
          </label>
        </>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      <div className="accion-fija">
        <p className="pie-auto">{falta || `Se guarda con la hora ${hora(new Date().toISOString())}, tu nombre y camión`}</p>
        <button type="button" className="boton primario grande" disabled={!listo} onClick={guardar}>
          {tipo === 'retiro' ? 'Guardar retiro' : 'Guardar incidencia'}
        </button>
      </div>

      <Hoja abierta={elegirPunto} alCerrar={() => setElegirPunto(false)} titulo="Elegir punto">
        <h2 className="hoja-titulo">Elegir punto</h2>
        <label className="buscador">
          <Icono n="buscar" />
          <input autoFocus value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Nombre, calle o comuna" aria-label="Buscar punto" />
        </label>
        <ul className="lista-puntos">
          {filtrados.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className={p.id === puntoId ? 'item-punto activo' : 'item-punto'}
                onClick={() => {
                  setPuntoId(p.id)
                  setMaterial(p.materiales[0])
                  setElegirPunto(false)
                }}
              >
                <strong>{p.nombre}</strong>
                <span>
                  {p.direccion} · {p.comuna}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Hoja>

      <Hoja abierta={!!guardado} alCerrar={() => ir('hoy')} titulo="Guardado">
        <div className="exito">
          <span className="exito-check">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12l5 5L20 7" className="trazo" />
            </svg>
          </span>
          <h2>{sync.enLinea && sync.conServidor && sync.sesion ? 'Guardado' : 'Guardado en el teléfono'}</h2>
          <p>
            {guardado?.tipo === 'incidencia' ? guardado.incidencia : `${guardado?.material} · ${kg(guardado?.cantidad)}`} · {fotos.length} foto{fotos.length === 1 ? '' : 's'}
            <br />
            {sync.enLinea && sync.conServidor && sync.sesion ? 'Se está subiendo ahora.' : 'Se subirá solo cuando haya señal.'}
          </p>
          <div className="fila-botones">
            <button type="button" className="boton secundario" onClick={otro}>
              Registrar otro
            </button>
            <a className="boton oscuro" href="#/hoy">
              Volver a Hoy
            </a>
          </div>
        </div>
      </Hoja>
    </div>
  )
}
