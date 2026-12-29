import { sector, sectorKey, site, size, settlement } from '../scene/generation.ts'
import { roles, hostPoint, recipient, pickups, names, distance, type Journal, type Role } from './quests.ts'
import type { Ledger } from './journey.ts'

export type Point = { x: number; z: number }
export type Place = Point & { kind: 'village' | 'temple' | 'shrine' | 'ruin'; name: string; opened?: boolean }
export type Objective = Point & { role: Role; name: string }
export const revealRadius = 26
const stride = 3
const keyOf = (p: Point) => sectorKey(Math.round(p.x / stride), Math.round(p.z / stride))

// Only footsteps reveal the world. Loading a sector, looking across the fog or
// panning the map must never count as a visit.
export function exploration(seed: number) {
  const key = 'gm:kukulcan:mapa:v1:' + seed
  const seen = new Set<string>()
  let dirty = false
  function merge(raw: string | null) {
    if (!raw) return
    let keys: unknown
    try {
      keys = JSON.parse(raw)
    } catch {
      return
    }
    if (!Array.isArray(keys)) return
    for (const s of keys) if (typeof s === 'string' && /^-?\d{1,10}:-?\d{1,10}$/.test(s)) seen.add(s)
  }
  function visit(p: Point) {
    const k = keyOf(p)
    if (!seen.has(k)) {
      seen.add(k)
      dirty = true
    }
  }
  function save(storage: Pick<Storage, 'getItem' | 'setItem'>) {
    if (!dirty) return
    merge(storage.getItem(key))
    storage.setItem(key, JSON.stringify([...seen]))
    dirty = false
  }
  function snapshot(ledger: Ledger, book: Journal) {
    // Old saves have no trail. Recover only locations proved by past actions.
    const keys = new Set(seen)
    for (const id of Object.keys(ledger)) {
      if (!id.startsWith('1:' + seed + ':')) continue
      const [, , i, j] = id.split(':').map(Number)
      const s = site(seed, i, j)
      if (s?.id === id) keys.add(keyOf({ x: i * size + s.x, z: j * size + s.z }))
    }
    for (const role of roles) {
      const m = book[role]
      if (!m) continue
      const origin = hostPoint(seed, { ...m, role })
      if (origin) keys.add(keyOf(origin))
      if (m.done) {
        const end = hostPoint(seed, recipient(seed, role, m))
        if (end) keys.add(keyOf(end))
      }
    }
    const samples = [...keys].map((s) => {
      const [i, j] = s.split(':').map(Number)
      return { x: i * stride, z: j * stride }
    })
    const places = new Map<string, Place>()
    for (const p of samples) {
      for (let i = sector(p.x) - 1; i <= sector(p.x) + 1; i++)
        for (let j = sector(p.z) - 1; j <= sector(p.z) + 1; j++) {
          const v = settlement(seed, i, j)
          if (v) {
            const at = { x: i * size + v.side * 10, z: j * size }
            if (distance(at, p) <= revealRadius)
              places.set(sectorKey(i, j), {
                ...at,
                kind: 'village',
                name: v.south ? 'La Milpa' : 'El Embarcadero',
              })
          }
          const s = site(seed, i, j)
          if (!s) continue
          const at = { x: i * size + s.x, z: j * size + s.z }
          if (distance(at, p) <= revealRadius)
            places.set(s.id, {
              ...at,
              kind: s.xp === 50 ? 'temple' : s.xp === 25 ? 'shrine' : 'ruin',
              name: s.xp === 50 ? 'Templo' : s.xp === 25 ? 'Santuario' : 'Ruinas',
              opened: !!ledger[s.id],
            })
        }
    }
    return { seed, samples, places: [...places.values()] }
  }
  return { key, merge, save, visit, snapshot }
}
export type Atlas = ReturnType<ReturnType<typeof exploration>['snapshot']>

// Pin every outstanding pickup, then the actual recipient, even when the
// compass is temporarily routing the player to a bridge.
export function objectives(seed: number, book: Journal): Objective[] {
  const all: Objective[] = []
  for (const role of roles) {
    const mission = book[role]
    if (!mission || mission.done) continue
    const items = pickups(seed, role, mission)
    if (items.length) {
      for (const item of items) all.push({ ...item, name: item.kind === 'remo' ? 'Remo' : 'Mazorca' })
    } else {
      const host = recipient(seed, role, mission)
      const point = hostPoint(seed, host)
      if (point) all.push({ ...point, role, name: names[host.role] })
    }
  }
  return all
}
