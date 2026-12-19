import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './lib/db'
import { Icono, type NombreIcono } from './ui'
import Hoy from './screens/Hoy'
import Registro from './screens/Registro'
import Pendientes from './screens/Pendientes'
import Calendario from './screens/Calendario'
import Ajustes from './screens/Ajustes'

export interface Ruta {
  vista: 'hoy' | 'registro' | 'pendientes' | 'calendario' | 'ajustes'
  params: URLSearchParams
}

function leerRuta(): Ruta {
  const [camino, q] = location.hash.replace(/^#\/?/, '').split('?')
  const vistas: Ruta['vista'][] = ['hoy', 'registro', 'pendientes', 'calendario', 'ajustes']
  const vista = vistas.includes(camino as Ruta['vista']) ? (camino as Ruta['vista']) : window.innerWidth >= 1100 ? 'calendario' : 'hoy'
  return { vista, params: new URLSearchParams(q) }
}

export function ir(destino: string) {
  location.hash = destino.startsWith('#') ? destino : `#/${destino}`
}

const NAV: { vista: Ruta['vista']; etiqueta: string; icono: NombreIcono }[] = [
  { vista: 'hoy', etiqueta: 'Hoy', icono: 'hoy' },
  { vista: 'pendientes', etiqueta: 'Pendientes', icono: 'nube' },
  { vista: 'calendario', etiqueta: 'Calendario', icono: 'calendario' },
  { vista: 'ajustes', etiqueta: 'Ajustes', icono: 'ajustes' }
]

export default function App() {
  const [ruta, setRuta] = useState(leerRuta)
  useEffect(() => {
    const f = () => setRuta(leerRuta())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const pendientes = useLiveQuery(() => db.retiros.where('sync').anyOf('pendiente', 'error', 'subiendo').count(), [], 0)

  const pantalla = {
    hoy: <Hoy pendientes={pendientes} />,
    registro: <Registro params={ruta.params} />,
    pendientes: <Pendientes />,
    calendario: <Calendario />,
    ajustes: <Ajustes />
  }[ruta.vista]

  const enRegistro = ruta.vista === 'registro'

  return (
    <div className={`marco ${ruta.vista === 'calendario' ? 'ancho' : ''}`}>
      {!enRegistro && (
        <nav className="nav" aria-label="Secciones">
          <span className="marca">
            <img src="/icon.svg" alt="" width={28} height={28} />
            Acopio
          </span>
          {NAV.map((n) => (
            <a key={n.vista} href={`#/${n.vista}`} className={ruta.vista === n.vista ? 'nav-item activo' : 'nav-item'} aria-current={ruta.vista === n.vista ? 'page' : undefined}>
              <span className="nav-icono">
                <Icono n={n.icono} />
                {n.vista === 'pendientes' && pendientes > 0 && <span className="insignia">{pendientes}</span>}
              </span>
              {n.etiqueta}
            </a>
          ))}
        </nav>
      )}
      <main className="contenido" key={ruta.vista}>
        {pantalla}
      </main>
    </div>
  )
}
