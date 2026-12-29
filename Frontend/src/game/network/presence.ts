import type { Location } from '../progress/journey.ts'

export const jungleSeed = 0x4d415941
export const roomName = 'selva-01'
export const roomSize = 20
export type Explorer = Location & { id: number }
export type Status = 'solo' | 'connecting' | 'online' | 'retrying' | 'full' | 'unavailable'
export type Party = { status: Status; me: number; others: Explorer[] }
export function alias(id: number) {
  const names = ['Jaguar', 'Quetzal', 'Venado', 'Colibrí', 'Águila', 'Ocelote', 'Tapir', 'Garza']
  return names[(id - 1) % names.length] + ' ' + id
}

// Only Photon-assigned player numbers identify peers. Never accept user-provided
// names, terrain, exploration or quest state from another browser.
export function collect(
  me: number,
  members: ReadonlyMap<number, { isInactive: boolean }>,
  replicas: Iterable<Location & { object: { owner: number } }>,
) {
  const found = new Map<number, Explorer>()
  for (const replica of replicas) {
    const id = replica.object.owner
    if (id === me || id <= 0 || members.get(id)?.isInactive !== false || found.has(id)) continue
    const { x, z, yaw } = replica
    if (!(Math.max(Math.abs(x), Math.abs(z)) < 1e10) || !Number.isFinite(yaw)) continue
    found.set(id, { id, x, z, yaw })
    if (found.size === roomSize - 1) break
  }
  return [...found.values()]
}

export function createPresence() {
  let state: Party = { status: 'solo', me: 0, others: [] }
  const listeners = new Set<() => void>()
  return {
    read: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    publish(status: Status, me = 0, others: Explorer[] = []) {
      const prior = state.others
      if (
        state.status === status &&
        state.me === me &&
        prior.length === others.length &&
        others.every(({ id, x, z, yaw }, i) => {
          const p = prior[i]
          return p.id === id && p.x === x && p.z === z && p.yaw === yaw
        })
      )
        return
      state = { status, me, others }
      listeners.forEach((notify) => notify())
    },
  }
}
export type Presence = ReturnType<typeof createPresence>

export function approach(position: Location, target: Location, dt: number) {
  const dx = target.x - position.x,
    dz = target.z - position.z
  const distance = Math.hypot(dx, dz)
  if (distance > 4) {
    position.x = target.x
    position.z = target.z
    position.yaw = target.yaw
    return 0
  }
  const k = 1 - Math.exp(-14 * dt)
  const turn = target.yaw - position.yaw
  position.x += dx * k
  position.z += dz * k
  position.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k
  return distance * k
}
