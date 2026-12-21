# Jornada

Los supervisores anotan las tareas que van haciendo en el día y la jefatura las revisa.

- **Supervisor (teléfono):** calendario del día por horas. Toca una hora para agregar una tarea; toca una tarea para editarla o borrarla. Funciona sin señal: lo anotado queda en el teléfono y se sube solo cuando vuelve la conexión.
- **Jefatura (escritorio):** cuántas tareas anotó cada supervisor hoy, ayer y en los últimos 7 días, quién no ha anotado nada hoy, un gráfico de las últimas dos semanas y, al hacer clic en un supervisor, la lista de lo que anotó cada día.

## Probarlo

Requiere Node 20 o superior.

```bash
npm install
npm run dev
```

Abre la dirección que aparece (en el teléfono, usa la dirección de red, por ejemplo `http://192.168.x.x:5173`).

Sin servidor configurado arranca en **modo demo**: trae seis supervisores y dos semanas de tareas de ejemplo, y en la pantalla de entrada eliges si entras como supervisor o como jefatura. Todo queda solo en ese navegador.

## Conectar Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com) (región São Paulo, la más cercana a Chile).
2. En **SQL Editor**, ejecuta `supabase/migrations/0001_jornada.sql`. Se puede ejecutar más de una vez.
3. En **Authentication > Users**, crea a cada persona con correo y clave.
4. Agrega su perfil en **SQL Editor**:
   ```sql
   insert into perfiles (id, nombre, rol)
   select id, 'Camila Muñoz', 'supervisor' from auth.users where email = 'camila@empresa.cl';
   ```
   Usa `'jefe'` como rol para la jefatura.
5. Copia `.env.example` como `.env` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Project Settings > API).
6. `npm run build` genera la carpeta `dist`, que se publica en cualquier hosting estático con HTTPS (Vercel, Netlify, Cloudflare Pages).

## Cómo está hecho

| Pieza | Qué usa |
| --- | --- |
| App | React 19 + Vite, instalable como PWA (`vite-plugin-pwa`) |
| Sin señal | IndexedDB con Dexie; cada cambio queda marcado y se sube al volver la red |
| Servidor | Supabase: Postgres, login y permisos por fila |

- `src/screens/Dia.tsx`: calendario del supervisor (crear, editar, borrar con deshacer).
- `src/screens/Panel.tsx`: dashboard de la jefatura.
- `src/lib/sync.ts`: subida y bajada. Subir es idempotente (mismo id = misma tarea) y nunca se pisa un cambio local que aún no sube.
- `src/lib/ejemplo.ts`: datos del modo demo.

### Reglas en el servidor

- Un supervisor solo ve, crea y edita sus propias tareas. La jefatura solo lee.
- Nadie puede borrar filas: "borrar" marca la tarea como borrada.
- Cada creación, edición, borrado o restauración queda en `tareas_historial` con la versión anterior. Solo la jefatura lo puede leer.
- Cada tarea guarda la hora del teléfono y la hora en que la recibió el servidor, que el teléfono no puede cambiar.

En iPhone, Safari no sincroniza en segundo plano: los cambios se suben al abrir la app.

## Publicar en Render

`render.yaml` ya está listo: sitio estático que compila con `npm run build` y publica `dist`. En Render, define `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en las variables de entorno del servicio. Sin ellas, el sitio queda en modo demo.
