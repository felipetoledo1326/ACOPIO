# Acopio

Registro y trazabilidad de retiros de reciclaje. El equipo de terreno registra cada retiro desde el teléfono (foto, material y cantidad) **aunque no haya señal**, y el supervisor revisa todo en un calendario con el historial completo.

- **App de terreno** (móvil): Hoy, Nuevo registro, Pendientes.
- **Supervisión** (escritorio): Calendario día / semana / mes con detalle, foto, historial, validar y corregir.
- **Nada se borra**: cada corrección guarda el antes, el después y el motivo.
- **Sin GPS**: la ubicación no se captura en la app (la empresa usa su propio sistema). El punto se elige desde la ruta del día o buscándolo.

## Stack

| Capa | Tecnología |
| --- | --- |
| App (PWA) | React 19 + Vite + TypeScript |
| Offline | Service worker (vite-plugin-pwa / Workbox) + IndexedDB (Dexie) |
| Servidor | Supabase: Postgres, Auth, Storage (bucket privado `fotos`) |

## Empezar

Requisitos: Node 20 o superior.

```bash
npm install
npm run dev
```

Abre la URL que muestra la consola. Desde el teléfono, en la misma red wifi, usa la dirección `http://<ip-del-pc>:5173`.

Sin configurar nada, la app arranca en **modo local**: carga puntos, rutas y retiros de ejemplo y guarda todo solo en ese equipo. Sirve para probar la experiencia. En *Ajustes* puedes quitar o volver a cargar los datos de ejemplo.

> La cámara y la instalación como app requieren HTTPS en el teléfono. Para probar en terreno, despliega en Vercel o Cloudflare Pages (gratis) o usa un túnel HTTPS.

## Conectar Supabase

1. Crea un proyecto en Supabase (región **São Paulo**, la más cercana a Santiago).
2. En *SQL Editor* ejecuta, en orden:
   - `supabase/migrations/0001_esquema.sql` (tablas, reglas de seguridad y bucket de fotos)
   - `supabase/migrations/0002_puntos_ejemplo.sql` (opcional, puntos de prueba)
3. Copia `.env.example` como `.env` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (*Project Settings › API*).
4. Crea los usuarios en *Authentication › Users*. Por defecto quedan como `operador`; para un supervisor:
   ```sql
   update perfiles set rol = 'supervisor' where id = '<uuid del usuario>';
   ```
5. Cada persona entra con su correo y clave en *Ajustes*.

## Cómo funciona sin señal

1. Al guardar, el teléfono crea el registro con su propio ID y su hora, y lo guarda junto a las fotos (comprimidas a ~300 KB) en IndexedDB.
2. La app pide al navegador almacenamiento persistente para que no borre esos datos.
3. Cuando hay señal sube primero el archivo de la foto, después el registro y luego la fila de la foto con su huella SHA-256. Si se corta, reintenta con el mismo ID, sin duplicar.
4. Reintenta al recuperar la red, al volver a abrir la app y cada minuto. En iPhone esto solo ocurre con la app abierta: Safari no permite sincronizar en segundo plano.
5. El servidor fija su propia hora de recepción (`recibido_en`), que el teléfono no puede alterar.

## Estructura

```
src/
  lib/db.ts         base local (Dexie): puntos, paradas, retiros, fotos, eventos
  lib/sync.ts       cola de subida, bajada para el supervisor, estado de conexión
  lib/acciones.ts   guardar, validar y corregir (con historial)
  lib/imagen.ts     compresión de fotos y huella SHA-256
  lib/ejemplo.ts    datos de ejemplo para modo local
  screens/          Hoy, Registro, Pendientes, Calendario, Ajustes
  estilos.css       diseño y animaciones (respeta "reducir movimiento")
supabase/migrations/ esquema SQL y reglas de seguridad
```

## Próximos pasos

- Administración de puntos, rutas y usuarios desde la app (hoy se hace en Supabase).
- Reportes mensuales exportables a Excel / PDF.
- Cruce opcional con el sistema GPS de la empresa por camión y hora.
- Si el equipo usa mayoritariamente iPhone, evaluar envolver la app con Capacitor o pasar a Expo para sincronizar en segundo plano.
