import { sector, settlement, size, riverZ, riverPeriod } from '../scene/generation.ts'

export const roles = ['milpera', 'alfarera', 'canoero', 'tejedor'] as const
export type Role = (typeof roles)[number]
type Point = { x: number; z: number }
export type Host = { role: Role; i: number; j: number }
export type Mission = { i: number; j: number; picked: number[]; done: boolean }
export type Journal = Partial<Record<Role, Mission>>
export type Pickup = { role: Role; index: number; kind: 'mazorca' | 'remo' } & Point
export type QuestAction = { type: 'quest'; seed: number; role: Role; position: Point } & (
  | { step: 'accept' | 'deliver'; host: Host }
  | { step: 'pick'; index: number }
)

export const quests = {
  milpera: {
    title: 'Semillas para la milpa',
    xp: 25,
    recipient: 'milpera',
    offer:
      '¿Me ayudas con la próxima siembra? Busca tres mazorcas maduras junto a los surcos y tráemelas. Guardaré los mejores granos.',
    cargo: 'las mazorcas',
    thanks: 'Con estas mazorcas tendremos semilla para la próxima siembra. ¡Gracias por la ayuda!',
  },
  alfarera: {
    title: 'Barro al otro lado',
    xp: 30,
    recipient: 'canoero',
    offer:
      'El canoero de El Embarcadero espera dos jarras para guardar agua. Ya las envolví en hojas. ¿Puedes llevárselas por el puente?',
    cargo: 'las jarras',
    thanks: '¡Llegaron enteras! Ahora sí podremos llevar agua para todo el viaje.',
  },
  canoero: {
    title: 'El remo perdido',
    xp: 20,
    recipient: 'canoero',
    offer:
      'La corriente me quitó el remo al desembarcar. Vi la punta azul entre los juncos de esta orilla. ¿Puedes buscarlo y traérmelo?',
    cargo: 'el remo',
    thanks: '¡Mi remo! Reconocería esa punta azul en cualquier parte. Mañana podré volver al río.',
  },
  tejedor: {
    title: 'Una manta para la cosecha',
    xp: 25,
    recipient: 'milpera',
    offer:
      'La milpera me encargó una manta para llevar el maíz. La terminé esta mañana. ¿Se la entregas en La Milpa?',
    cargo: 'la manta',
    thanks:
      '¡La manta del tejedor! Mira cómo se juntan las cuatro puntas. Así puedo cargar el maíz a la espalda.',
  },
} as const
export const names = { milpera: 'Milpera', alfarera: 'Alfarera', canoero: 'Canoero', tejedor: 'Tejedor' }
export const southern = (role: Role) => role === 'milpera' || role === 'alfarera'
export const home = (role: Role) => (southern(role) ? 'La Milpa' : 'El Embarcadero')
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const sameHost = (a: Host, b: Host) => a.role === b.role && a.i === b.i && a.j === b.j
export const hostOffset = (role: Role, side: number) =>
  role === 'milpera' || role === 'canoero' ? { x: side * 6.95, z: 2.35 } : { x: side * 7.67, z: -4.85 }

export function hostPoint(seed: number, { role, i, j }: Host) {
  if (!roles.includes(role) || !Number.isInteger(i) || !Number.isInteger(j)) return
  const village = settlement(seed, i, j)
  if (!village || village.south !== southern(role)) return
  const local = hostOffset(role, village.side)
  return { x: i * size + local.x, z: j * size + local.z }
}

// Repeated villages have identical roles. Deliver to one specific household
// on the opposite bank, even when the nearest crossing has no village.
export function recipient(seed: number, role: Role, mission: Mission): Host {
  const { i, j } = mission
  const to = quests[role].recipient
  if (to === role) return { i, j, role }
  const row = j + (southern(role) ? -1 : 1)
  for (let r = 0; r <= 3; r++) {
    for (const col of [i + r, i - r]) if (settlement(seed, col, row)) return { i: col, j: row, role: to }
  }
  throw new Error('Falta la aldea del puente')
}

const maize = [
  [7.4, 7.3],
  [9.65, 10.1],
  [13.86, 8.05],
]
const paddle = [[6.85, 10.55]]
function spots(role: Role) {
  return role === 'milpera' ? maize : role === 'canoero' ? paddle : []
}
export function pickups(seed: number, role: Role, mission: Mission): Pickup[] {
  const side = settlement(seed, mission.i, mission.j)!.side
  return spots(role).flatMap(([x, z], index) =>
    mission.picked.includes(index)
      ? []
      : [
          {
            role,
            index,
            kind: role === 'milpera' ? 'mazorca' : 'remo',
            x: mission.i * size + side * x,
            z: mission.j * size + z,
          },
        ],
  )
}
export const ready = (role: Role, m: Mission) => !m.done && m.picked.length === spots(role).length
export function instruction(role: Role, m: Mission) {
  if (m.done) return 'Completada'
  if (!ready(role, m))
    return role === 'milpera' ? 'Recoge mazorcas · ' + m.picked.length + '/3' : 'Busca el remo en la orilla'
  return {
    milpera: 'Vuelve con la milpera',
    canoero: 'Devuelve el remo al canoero',
    alfarera: 'Lleva las jarras al canoero',
    tejedor: 'Lleva la manta a la milpera',
  }[role]
}

export function questGoal(seed: number, role: Role, m: Mission, player: Point) {
  const item = pickups(seed, role, m).sort((a, b) => distance(player, a) - distance(player, b))[0]
  const to = recipient(seed, role, m)
  const goal = item
    ? { x: item.x, z: item.z, goal: item.kind === 'remo' ? 'Remo' : 'Mazorca' }
    : { ...hostPoint(seed, to)!, goal: names[to.role] }
  const dir = Math.sign(goal.z - player.z)
  // Guide to the near end first, then straight along the deck to the far exit.
  let river = riverZ(player.z)
  if ((player.z - river) * dir > 5) river += dir * riverPeriod
  if ((goal.z - river) * dir > 5 && dir) {
    const x = sector(player.x) * size
    const approach = Math.abs(player.x - x) > 1.1 && (river - player.z) * dir > 4
    return { x, z: river + (approach ? -5.75 : 5.75) * dir, goal: 'Puente' }
  }
  return goal
}

export function advance(book: Journal, a: QuestAction): Mission | undefined {
  const { role, position, seed } = a
  if (!roles.includes(role) || seed !== seed >>> 0) return
  const current = book[role]
  if (a.step === 'pick') {
    if (!current || current.done) return
    const item = pickups(seed, role, current).find((p) => p.index === a.index)
    if (item && distance(item, position) < 1.85) return { ...current, picked: [...current.picked, a.index] }
    return
  }
  const point = hostPoint(seed, a.host)
  if (!point || !(distance(point, position) < 2.52)) return
  if (a.step === 'accept' && !current && role === a.host.role)
    return { i: a.host.i, j: a.host.j, picked: [], done: false }
  if (
    a.step === 'deliver' &&
    current &&
    ready(role, current) &&
    sameHost(recipient(seed, role, current), a.host)
  )
    return { ...current, done: true }
}
