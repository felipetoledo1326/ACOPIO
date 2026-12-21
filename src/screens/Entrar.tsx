import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { entrarConClave, fijarPersona } from '../lib/sesion'
import { supabase } from '../lib/supabase'
import { iniciales } from '../ui'

export default function Entrar() {
  return (
    <div className="entrar">
      <div className="entrar-caja">
        <div className="entrar-marca">
          <img src="/icon.svg" alt="" width={56} height={56} />
          <h1>Jornada</h1>
          <p>Lo que hiciste hoy, anotado al momento.</p>
        </div>
        {supabase ? <ConClave /> : <Demo />}
      </div>
    </div>
  )
}

function ConClave() {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setError(await entrarConClave(email, clave))
    setEnviando(false)
  }

  return (
    <form className="tarjeta formulario" onSubmit={enviar}>
      <label className="grupo">
        <span className="leyenda">Correo</span>
        <input className="campo" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="grupo">
        <span className="leyenda">Clave</span>
        <input className="campo" type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="boton primario grande" type="submit" disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
      {!navigator.onLine && <p className="tenue centro">Para entrar la primera vez necesitas señal.</p>}
    </form>
  )
}

function Demo() {
  const personas = useLiveQuery(() => db.personas.toArray(), [], [])
  const supervisores = personas.filter((p) => p.rol === 'supervisor').sort((a, b) => a.nombre.localeCompare(b.nombre))
  const jefes = personas.filter((p) => p.rol === 'jefe')
  return (
    <div className="demo">
      <p className="aviso-demo">
        <strong>Modo demo.</strong> Sin servidor configurado: los datos son de ejemplo y quedan solo en este equipo.
      </p>
      <section className="tarjeta">
        <h2 className="seccion">Entrar como supervisor</h2>
        <div className="lista-personas">
          {supervisores.map((p) => (
            <button key={p.id} type="button" className="persona-boton" onClick={() => void fijarPersona(p)}>
              <span className="avatar">{iniciales(p.nombre)}</span>
              {p.nombre}
            </button>
          ))}
        </div>
      </section>
      <section className="tarjeta">
        <h2 className="seccion">Entrar como jefatura</h2>
        <div className="lista-personas">
          {jefes.map((p) => (
            <button key={p.id} type="button" className="persona-boton oscuro" onClick={() => void fijarPersona(p)}>
              <span className="avatar">{iniciales(p.nombre)}</span>
              {p.nombre}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
