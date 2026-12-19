import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Foto, type Retiro } from '../lib/db'
import { hora, haceCuanto, isoDia, kg } from '../lib/fecha'
import { tamano } from '../lib/imagen'
import { sincronizar } from '../lib/sync'
import { Icono, PildoraSync, useEstadoSync, useUrlBlob } from '../ui'

function Fila({ r, foto, nombre, nFotos }: { r: Retiro; foto?: Foto; nombre: string; nFotos: number }) {
  const url = useUrlBlob(foto?.thumb)
  const estado =
    r.sync === 'subiendo' ? 'Subiendo…' : r.sync === 'error' ? `No se pudo subir: ${r.error ?? 'reintentando'}` : 'Esperando señal'
  return (
    <li className="tarjeta cola-fila">
      <span className="cola-foto">{url ? <img src={url} alt="" /> : <Icono n="camara" />}</span>
      <span className="cola-texto">
        <strong>
          {nombre} · {r.tipo === 'incidencia' ? r.incidencia : `${r.material} ${kg(r.cantidad)}`}
        </strong>
        {r.sync === 'subiendo' && (
          <span className="barra fina">
            <span className="indeterminada" />
          </span>
        )}
        <span className={r.sync === 'error' ? 'tenue error-texto' : 'tenue'}>
          {hora(r.capturadoEn)} · {estado}
          {nFotos > 1 ? ` · ${nFotos} fotos` : ''}
        </span>
      </span>
      {r.sync === 'subiendo' ? <span className="punto girando verde" /> : <span className={r.sync === 'error' ? 'punto rojo' : 'punto ambar'} />}
    </li>
  )
}

export default function Pendientes() {
  const e = useEstadoSync()
  const datos = useLiveQuery(async () => {
    const cola = await db.retiros.where('sync').anyOf('pendiente', 'subiendo', 'error').sortBy('capturadoEn')
    const puntos = new Map((await db.puntos.toArray()).map((p) => [p.id, p.nombre]))
    const fotos = await db.fotos.where('retiroId').anyOf(cola.map((r) => r.id)).toArray()
    const hoy = new Date(isoDia() + 'T00:00:00').toISOString()
    const subidosHoy = (await db.retiros.where('capturadoEn').aboveOrEqual(hoy).toArray()).filter((r) => r.sync === 'ok')
    return { cola, puntos, fotos, subidosHoy }
  }, [])
  if (!datos) return <div className="pantalla" />
  const { cola, puntos, fotos, subidosHoy } = datos
  const peso = fotos.reduce((s, f) => s + (f.blob?.size ?? 0), 0)
  const ultimo = subidosHoy.map((r) => r.recibidoEn ?? '').sort().pop()

  return (
    <div className="pantalla">
      <header className="cabecera">
        <h1 className="titulo">Pendientes</h1>
        <PildoraSync pendientes={cola.length} />
      </header>

      {cola.length > 0 ? (
        <div className="tarjeta oscura resguardo">
          <div className="fila">
            <Icono n="check" t={28} g={2.4} />
            <div>
              <strong>
                {cola.length} registro{cola.length > 1 ? 's' : ''} a salvo
              </strong>
              <span>
                Guardados en este teléfono, con {fotos.length} foto{fotos.length === 1 ? '' : 's'} ({tamano(peso)})
              </span>
            </div>
          </div>
          <p>
            {e.conServidor
              ? 'Puedes seguir trabajando. Se suben solos al volver la señal; no borres la app ni sus datos.'
              : 'Falta conectar el servidor: por ahora los datos quedan solo en este equipo.'}
          </p>
        </div>
      ) : (
        <div className="vacio">
          <span className="vacio-ok">
            <Icono n="check" t={30} g={2.6} />
          </span>
          <p>Todo está subido</p>
          <p className="tenue">No hay nada esperando en este teléfono.</p>
        </div>
      )}

      {cola.length > 0 && (
        <>
          <h2 className="seccion">En cola</h2>
          <ul className="lista-cola">
            {cola.map((r) => {
              const propias = fotos.filter((f) => f.retiroId === r.id)
              return <Fila key={r.id} r={r} foto={propias[0]} nFotos={propias.length} nombre={puntos.get(r.puntoId) ?? 'Punto'} />
            })}
          </ul>
        </>
      )}

      <h2 className="seccion">Subidos hoy</h2>
      <div className="tarjeta fila-entre">
        <span>
          <strong>{subidosHoy.length} registros</strong> sincronizados
        </span>
        {ultimo && (
          <span className="ok-texto">
            <Icono n="check" t={16} g={3} /> {hora(ultimo)}
          </span>
        )}
      </div>

      {e.conServidor && (
        <div className="pie-pendientes">
          <button type="button" className="boton secundario grande" onClick={() => void sincronizar()} disabled={e.sincronizando}>
            {e.sincronizando ? 'Subiendo…' : 'Reintentar ahora'}
          </button>
          <p className="tenue centro">
            {e.error ? e.error : `Último intento ${haceCuanto(e.ultimoIntento)}`} · reintento automático cada minuto
          </p>
        </div>
      )}
    </div>
  )
}
