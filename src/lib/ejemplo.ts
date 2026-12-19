import { db, type Parada, type Punto, type Retiro, type Evento, uid, getAjuste, setAjuste } from './db'
import { isoDia, lunes, sumarDias } from './fecha'

/** Mismos IDs que supabase/migrations/0002_puntos_ejemplo.sql */
export const PUNTOS_EJEMPLO: Punto[] = [
  { id: '0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0001', nombre: 'Punto Limpio Plaza Ñuñoa', direccion: 'Av. Irarrázaval 3550', comuna: 'Ñuñoa', materiales: ['Cartón', 'Papel', 'PET', 'Latas'] },
  { id: '0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0002', nombre: 'Campana Irarrázaval 3400', direccion: 'Av. Irarrázaval 3400', comuna: 'Ñuñoa', materiales: ['Vidrio'] },
  { id: '0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0003', nombre: 'Contenedor Villa Olímpica', direccion: 'Av. Grecia 2350', comuna: 'Ñuñoa', materiales: ['PET', 'Latas', 'Tetra'] },
  { id: '0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0004', nombre: 'Punto Limpio Estadio Nacional', direccion: 'Av. Grecia 2001', comuna: 'Ñuñoa', materiales: ['PET', 'Latas', 'Cartón'] },
  { id: '0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0005', nombre: 'Campana Macul 4800', direccion: 'Av. Macul 4800', comuna: 'Macul', materiales: ['Vidrio'] },
  { id: '0b6f0a52-1c1e-4a39-9d55-0f1d3e8a0006', nombre: 'Punto Limpio Peñalolén', direccion: 'Av. Grecia 8735', comuna: 'Peñalolén', materiales: ['Cartón', 'Papel', 'PET'] }
]

export const MATERIALES = ['Cartón', 'Papel', 'PET', 'Vidrio', 'Latas', 'Tetra']
export const INCIDENCIAS = ['Punto desbordado', 'Contenedor dañado', 'Acceso bloqueado', 'Punto vacío', 'Material contaminado', 'Otra']

/** Carga puntos, una ruta por día y retiros de ejemplo, solo la primera vez y solo en modo local. */
export async function cargarEjemplo(conRetiros: boolean) {
  if ((await getAjuste('ejemplo')) === 'si') return
  const operador = await getAjuste('operador', 'J. Pérez')
  const camion = await getAjuste('camion', 'KJ-PT 42')
  await db.puntos.bulkPut(PUNTOS_EJEMPLO)

  const inicio = lunes(new Date())
  const paradas: Parada[] = []
  const retiros: Retiro[] = []
  const eventos: Evento[] = []
  const hoy = isoDia()

  for (let d = 0; d < 6; d++) {
    const fecha = sumarDias(inicio, d)
    const fIso = isoDia(fecha)
    // Rota el orden de los puntos para que cada día se vea distinto.
    const orden = PUNTOS_EJEMPLO.map((_, i) => PUNTOS_EJEMPLO[(i + d) % PUNTOS_EJEMPLO.length])
    orden.forEach((p, i) => {
      const parada: Parada = { id: uid(), fecha: fIso, puntoId: p.id, orden: i, operador, camion }
      paradas.push(parada)
      const pasado = fIso < hoy || (fIso === hoy && i < 2)
      if (!conRetiros || !pasado) return
      const t = new Date(fecha)
      t.setHours(8, i * 75 + ((i * 7 + d * 11) % 20))
      const esIncidencia = (d + i) % 7 === 3
      const material = p.materiales[(d + i) % p.materiales.length]
      const r: Retiro = {
        id: uid(),
        puntoId: p.id,
        paradaId: parada.id,
        tipo: esIncidencia ? 'incidencia' : 'retiro',
        material: esIncidencia ? undefined : material,
        cantidad: esIncidencia ? undefined : 40 + ((d * 53 + i * 97) % 580),
        incidencia: esIncidencia ? 'Punto desbordado' : undefined,
        unidad: 'kg',
        operador,
        camion,
        capturadoEn: t.toISOString(),
        recibidoEn: new Date(t.getTime() + 40 * 60000).toISOString(),
        estado: esIncidencia ? 'incidencia' : fIso < hoy && (d + i) % 3 !== 0 ? 'validado' : 'por_validar',
        version: 1,
        sync: 'local'
      }
      retiros.push(r)
      eventos.push({ id: uid(), retiroId: r.id, tipo: 'creado', detalle: 'Registrado en terreno', autor: operador, en: r.capturadoEn, sync: 'local' })
      eventos.push({ id: uid(), retiroId: r.id, tipo: 'sincronizado', detalle: 'Foto y datos recibidos', autor: 'Servidor', en: r.recibidoEn!, sync: 'local' })
      if (r.estado === 'validado')
        eventos.push({ id: uid(), retiroId: r.id, tipo: 'validado', detalle: 'Validado por supervisor', autor: 'M. Rojas', en: new Date(t.getTime() + 5 * 3600000).toISOString(), sync: 'local' })
    })
  }

  await db.transaction('rw', db.paradas, db.retiros, db.eventos, async () => {
    await db.paradas.bulkPut(paradas)
    await db.retiros.bulkPut(retiros)
    await db.eventos.bulkPut(eventos)
  })
  await setAjuste('ejemplo', 'si')
}

export async function borrarEjemplo() {
  const locales = await db.retiros.where('sync').equals('local').primaryKeys()
  await db.transaction('rw', db.retiros, db.eventos, db.paradas, db.ajustes, async () => {
    await db.retiros.bulkDelete(locales)
    await db.eventos.where('sync').equals('local').delete()
    await db.paradas.clear()
    await db.ajustes.put({ clave: 'ejemplo', valor: 'no' })
  })
}
