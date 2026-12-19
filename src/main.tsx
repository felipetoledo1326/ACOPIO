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
import { supabase } from './lib/supabase'
import { iniciarSincronizacion } from './lib/sync'

registerSW({ immediate: true })
void pedirAlmacenamientoPersistente()
// Sin servidor se cargan puntos, rutas y retiros de ejemplo para probar la app.
if (!supabase) void cargarEjemplo(true)
iniciarSincronizacion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
