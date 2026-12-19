import { useEffect, useState } from 'react'
import { getAjuste, setAjuste } from '../lib/db'
import { borrarEjemplo, cargarEjemplo } from '../lib/ejemplo'
import { supabase } from '../lib/supabase'
import { sincronizar } from '../lib/sync'
import { useEstadoSync, vibrar } from '../ui'

export default function Ajustes() {
  const [operador, setOperador] = useState('')
  const [camion, setCamion] = useState('')
  const [guardado, setGuardado] = useState(false)
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [msj, setMsj] = useState<string>()
  const [usuario, setUsuario] = useState<string>()
  const [ejemplo, setEjemplo] = useState('')
  const e = useEstadoSync()

  useEffect(() => {
    void (async () => {
      setOperador(await getAjuste('operador'))
      setCamion(await getAjuste('camion'))
      setEjemplo(await getAjuste('ejemplo'))
      const s = await supabase?.auth.getSession()
      setUsuario(s?.data.session?.user.email ?? undefined)
    })()
  }, [e.sesion])

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault()
    await setAjuste('operador', operador.trim())
    await setAjuste('camion', camion.trim().toUpperCase())
    vibrar(20)
    setGuardado(true)
    setTimeout(() => setGuardado(false), 1800)
  }

  async function entrar(ev: React.FormEvent) {
    ev.preventDefault()
    if (!supabase) return
    setMsj(undefined)
    const r = await supabase.auth.signInWithPassword({ email, password: clave })
    if (r.error) setMsj('No pudimos entrar. Revisa el correo y la clave.')
    else {
      setClave('')
      void sincronizar()
    }
  }

  return (
    <div className="pantalla">
      <header className="cabecera">
        <h1 className="titulo">Ajustes</h1>
      </header>

      <form className="tarjeta formulario" onSubmit={guardar}>
        <h2 className="seccion sin-margen">Este teléfono</h2>
        <label className="grupo">
          <span className="leyenda">Tu nombre</span>
          <input className="campo" value={operador} onChange={(x) => setOperador(x.target.value)} placeholder="Ej: J. Pérez" autoComplete="name" />
        </label>
        <label className="grupo">
          <span className="leyenda">Camión (patente)</span>
          <input className="campo" value={camion} onChange={(x) => setCamion(x.target.value)} placeholder="Ej: KJ-PT 42" />
        </label>
        <button className="boton primario grande" type="submit">
          {guardado ? '¡Listo!' : 'Guardar'}
        </button>
      </form>

      <section className="tarjeta formulario">
        <h2 className="seccion sin-margen">Servidor</h2>
        {!supabase ? (
          <>
            <p className="tenue">
              Modo local: los datos quedan solo en este equipo. Para sincronizar, completa el archivo <code>.env</code> con los datos de Supabase (ver README).
            </p>
            <div className="fila-botones">
              {ejemplo === 'si' ? (
                <button type="button" className="boton secundario" onClick={async () => { await borrarEjemplo(); setEjemplo('no') }}>
                  Quitar datos de ejemplo
                </button>
              ) : (
                <button type="button" className="boton secundario" onClick={async () => { await setAjuste('ejemplo', 'no'); await cargarEjemplo(true); setEjemplo('si') }}>
                  Cargar datos de ejemplo
                </button>
              )}
            </div>
          </>
        ) : usuario ? (
          <>
            <p>
              Conectado como <strong>{usuario}</strong>.
            </p>
            <button type="button" className="boton secundario" onClick={() => void supabase!.auth.signOut()}>
              Cerrar sesión
            </button>
            <p className="tenue">Si cierras sesión con registros pendientes, no se pierden: se suben al volver a entrar.</p>
          </>
        ) : (
          <form onSubmit={entrar} className="formulario">
            <label className="grupo">
              <span className="leyenda">Correo</span>
              <input className="campo" type="email" value={email} onChange={(x) => setEmail(x.target.value)} autoComplete="email" required />
            </label>
            <label className="grupo">
              <span className="leyenda">Clave</span>
              <input className="campo" type="password" value={clave} onChange={(x) => setClave(x.target.value)} autoComplete="current-password" required />
            </label>
            {msj && <p className="error" role="alert">{msj}</p>}
            <button className="boton primario grande" type="submit">
              Entrar
            </button>
          </form>
        )}
      </section>
      <p className="tenue centro">Acopio v0.1</p>
    </div>
  )
}
