import { db, uid, getAjuste, type Retiro } from './db'
import type { FotoProcesada } from './imagen'
import { sincronizar } from './sync'

export interface NuevoRetiro {
  puntoId: string
  paradaId?: string
  tipo: 'retiro' | 'incidencia'
  material?: string
  cantidad?: number
  incidencia?: string
  nota?: string
  fotos: { procesada: FotoProcesada; tomadaEn: string }[]
}

/** Guarda en el teléfono al instante. La subida ocurre después, sola. */
export async function guardarRetiro(n: NuevoRetiro): Promise<Retiro> {
  const operador = await getAjuste('operador', 'Operador')
  const camion = await getAjuste('camion', '')
  const ahora = new Date().toISOString()
  const r: Retiro = {
    id: uid(),
    puntoId: n.puntoId,
    paradaId: n.paradaId,
    tipo: n.tipo,
    material: n.tipo === 'retiro' ? n.material : undefined,
    cantidad: n.tipo === 'retiro' ? n.cantidad : undefined,
    incidencia: n.tipo === 'incidencia' ? n.incidencia : undefined,
    nota: n.nota?.trim() || undefined,
    unidad: 'kg',
    operador,
    camion,
    capturadoEn: ahora,
    estado: n.tipo === 'incidencia' ? 'incidencia' : 'por_validar',
    version: 1,
    sync: 'pendiente'
  }
  await db.transaction('rw', db.retiros, db.fotos, db.eventos, async () => {
    await db.retiros.add(r)
    await db.fotos.bulkAdd(
      n.fotos.map((f) => ({
        id: uid(),
        retiroId: r.id,
        blob: f.procesada.blob,
        thumb: f.procesada.thumb,
        hash: f.procesada.hash,
        tomadaEn: f.tomadaEn,
        sync: 'pendiente' as const
      }))
    )
    await db.eventos.add({
      id: uid(),
      retiroId: r.id,
      tipo: n.tipo === 'incidencia' ? 'incidencia' : 'creado',
      detalle: n.tipo === 'incidencia' ? `Incidencia: ${n.incidencia}` : 'Registrado en terreno',
      autor: operador,
      en: ahora,
      sync: 'pendiente'
    })
  })
  void sincronizar()
  return r
}

async function autorSupervisor() {
  return getAjuste('operador', 'Supervisor')
}

export async function validar(id: string) {
  const r = await db.retiros.get(id)
  if (!r || r.estado === 'validado') return
  const autor = await autorSupervisor()
  await db.transaction('rw', db.retiros, db.eventos, async () => {
    await db.retiros.update(id, { estado: 'validado', version: r.version + 1, sync: r.sync === 'local' ? 'local' : 'pendiente' })
    await db.eventos.add({
      id: uid(), retiroId: id, tipo: 'validado', detalle: 'Validado por supervisor', autor,
      en: new Date().toISOString(), sync: r.sync === 'local' ? 'local' : 'pendiente'
    })
  })
  void sincronizar()
}

/** Nada se borra: se guarda el antes y el después con el motivo. */
export async function corregir(id: string, cambios: Pick<Retiro, 'material' | 'cantidad'>, motivo: string) {
  const r = await db.retiros.get(id)
  if (!r) return
  const autor = await autorSupervisor()
  const antes = { material: r.material, cantidad: r.cantidad }
  await db.transaction('rw', db.retiros, db.eventos, async () => {
    await db.retiros.update(id, { ...cambios, version: r.version + 1, sync: r.sync === 'local' ? 'local' : 'pendiente' })
    await db.eventos.add({
      id: uid(), retiroId: id, tipo: 'corregido', detalle: motivo, autor, en: new Date().toISOString(),
      antes, despues: cambios, sync: r.sync === 'local' ? 'local' : 'pendiente'
    })
  })
  void sincronizar()
}
