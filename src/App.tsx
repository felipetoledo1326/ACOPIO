import { salir, usePersona, useSesionCargada } from './lib/sesion'
import { Icono, PildoraSync, iniciales } from './ui'
import Entrar from './screens/Entrar'
import Dia from './screens/Dia'
import Panel from './screens/Panel'

export default function App() {
  const cargada = useSesionCargada()
  const persona = usePersona()
  if (!cargada) return null
  if (!persona) return <Entrar />

  return (
    <div className={persona.rol === 'jefe' ? 'marco ancho' : 'marco'}>
      <header className="barra">
        <span className="marca">
          <img src="/icon.svg" alt="" width={26} height={26} />
          Jornada
        </span>
        <PildoraSync />
        <span className="persona" title={persona.nombre}>
          <span className="avatar" aria-hidden="true">
            {iniciales(persona.nombre)}
          </span>
          <span className="persona-nombre">{persona.nombre}</span>
        </span>
        <button type="button" className="boton-icono" onClick={() => void salir()} aria-label="Salir" title="Salir">
          <Icono n="salir" />
        </button>
      </header>
      <main className="contenido">{persona.rol === 'jefe' ? <Panel /> : <Dia persona={persona} />}</main>
    </div>
  )
}
