import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource-variable/inter'
import '@fontsource/space-grotesk/500.css'
import '@fontsource/space-grotesk/600.css'
import './estilos.css'
import App from './App'
import { pedirAlmacenamientoPersistente } from './lib/db'
import { cargarEjemplo } from './lib/ejemplo'
import { cargarSesion } from './lib/sesion'
import { supabase } from './lib/supabase'
import { iniciarSincronizacion } from './lib/sync'

registerSW({ immediate: true })
void pedirAlmacenamientoPersistente()
iniciarSincronizacion()
// Sin servidor se cargan supervisores y tareas de ejemplo para probar la app.
void (supabase ? Promise.resolve() : cargarEjemplo()).then(cargarSesion)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
