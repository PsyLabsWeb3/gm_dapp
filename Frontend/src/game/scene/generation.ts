import type { Prize } from '../progress/journey'

export const size = 32
export const step = 1
export const sector = (value: number) => Math.floor((value + size / 2) / size)
export const sectorKey = (x: number, z: number) => x + ':' + z

// Each feature gets its own stream. Changing leaf density cannot move a chest.
export function randomAt(seed: number, x: number, z: number) {
  let n = seed ^ Math.imul(x, 0x1f1f1f1f) ^ Math.imul(z, 0x79ac37c1)
  return () => {
    n = (n + 0x6d2b79f5) | 0
    let v = Math.imul(n ^ (n >>> 15), 1 | n)
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v)
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}

export function site(seed: number, i: number, j: number) {
  const rand = randomAt(seed, i, j)
  const first = i === 0 && j === 0
  const roll = rand()
  if (!first && roll > 0.56) return null
  const xp: Prize = first ? 10 : roll < 0.08 ? 50 : roll < 0.24 ? 25 : 10
  return {
    id: '1:' + seed + ':' + sectorKey(i, j),
    xp,
    x: first ? 0 : Math.round(rand() * 8 - 4),
    z: first ? -4 : Math.round(rand() * 6 - 3),
  }
}

export function pathX(z: number) {
  const bend = smooth((Math.abs(z - riverZ(z)) - 5) / 6)
  return 2.3 * Math.sin(z * 0.195) * bend
}
export const pathZ = (x: number) => 3.2 * Math.sin(x * 0.15)
export function trail(x: number, z: number) {
  const north = Math.abs(x - size * sector(x) - pathX(z))
  const east = Math.abs(z - size * sector(z) - pathZ(x))
  return Math.min(north, east)
}

function smooth(t: number) {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}

// Sample the same global surface on both sides of every sector boundary.
// Blend to a flat clearing around structures, with the full slope restored at the edge.
export function surface(seed: number) {
  const phase = seed % 503
  function hills(x: number, z: number) {
    const fade = smooth((Math.abs(z - riverZ(z)) - 8) / 32)
    return (
      bank +
      fade *
        (2.8 * Math.sin(x * 0.06 + phase) * Math.cos(z * 0.071) +
          1.8 * Math.sin(z * 0.13 + phase * 0.21) +
          0.63 * Math.cos(x * 0.21 + z * 0.08) +
          0.32 * Math.sin(x * 0.34 - z * 0.21))
    )
  }
  function vertex(x: number, z: number) {
    const i = sector(x),
      j = sector(z),
      landmark = site(seed, i, j)
    const d = channel(x, z)
    if (d < 4) return bank - 1.65 * smooth((4 - d) / 1.65)
    const edge = Math.max(Math.abs(x - i * size), Math.abs(z - j * size))
    if (settlement(seed, i, j)) {
      // Level the patio and adjacent ruin together, returning to the global
      // surface before the boundary. The riverbed takes precedence.
      return bank + (hills(x, z) - bank) * smooth((edge - 13) / 3)
    }
    if (!landmark) return hills(x, z)
    const cx = i * size + landmark.x,
      cz = j * size + landmark.z
    const flat = hills(cx, cz)
    const extent = landmark.xp === 50 ? 8 : 5
    const blend = smooth((Math.max(Math.abs(x - cx), Math.abs(z - cz)) - extent) / (12 - extent))
    const ground = flat + (hills(x, z) - flat) * blend
    return bank + (ground - bank) * smooth(Math.abs(z - riverZ(z)) - 4)
  }
  // Follow the exact diagonal used by the terrain mesh.
  function height(x: number, z: number) {
    const a = Math.floor(x / step) * step,
      b = Math.floor(z / step) * step
    const u = (x - a) / step,
      v = (z - b) / step
    const h00 = vertex(a, b),
      h11 = vertex(a + step, b + step)
    return u >= v
      ? h00 * (1 - u) + vertex(a + step, b) * (u - v) + h11 * v
      : h00 * (1 - v) + vertex(a, b + step) * (v - u) + h11 * u
  }
  const floor = (x: number, z: number) => (crossing(x, z) ? deck : height(x, z))
  return { vertex, height, floor }
}

// Each river runs between two rows of sectors. Keep the bends small enough
// for the northernmost temple foundation, even at the outer bank.
export const bank = 0.44
export const deck = bank + 0.12
export const riverPeriod = 4 * size
export const riverRow = (z: number) => Math.round((z + size / 2) / riverPeriod)
export const riverZ = (z: number) => riverRow(z) * riverPeriod - size / 2
export const meander = (x: number) => 0.84 * Math.sin((x * 2 * Math.PI) / size)
export function channel(x: number, z: number) {
  return Math.abs(z - riverZ(z) - meander(x))
}
export function crossing(x: number, z: number) {
  return Math.abs(x - sector(x) * size) < 1.22 && Math.abs(z - riverZ(z)) <= 5
}
export function passable(x: number, z: number) {
  return crossing(x, z) || channel(x, z) >= 3.95
}

export function cottagePoint(side: number, k: number) {
  return { x: side * (11.52 + 0.21 * k), z: k * 4.48 }
}
export const reverseTemple = (j: number, z: number) => j % 4 === 0 && z < -1

export function settlement(seed: number, i: number, j: number) {
  const south = j % 4 === 0
  if (!south && (j + 1) % 4 !== 0) return null
  // A pair of villages at the first bridge, then scattered hamlets upstream.
  const rand = randomAt(seed + 481, i, j)
  if (i % 6 !== 0 && rand() > 0.28) return null
  const dx = site(seed, i, j)?.x ?? 0
  const side = dx ? -Math.sign(dx) : south ? -1 : 1
  return { side, south }
}

export function cliff(seed: number, i: number, j: number) {
  const village = settlement(seed, i, j)
  const rand = randomAt(seed + 723, i, j)
  const landmark = site(seed, i, j)
  if (i === 0 && j === 0) return { side: 1, end: -1 }
  if (village || rand() > 0.43) return null
  const side = landmark?.x ? -Math.sign(landmark.x) : rand() < 0.5 ? 1 : -1
  const end = j % 4 === 0 ? -1 : (j + 1) % 4 === 0 || rand() < 0.5 ? 1 : -1
  return { side, end }
}

// Every sixth bridge has a pair of villages. Search for the nearest host
// using absolute coordinates, even as the scene recenters.
export function nearestVillage(seed: number, x: number, z: number) {
  const cx = sector(x),
    cz = sector(z)
  let best = Infinity,
    point
  for (let i = cx - 6; i <= cx + 6; i++)
    for (let j = cz - 6; j <= cz + 6; j++) {
      const v = settlement(seed, i, j)
      if (!v) continue
      const px = i * size + v.side * 6.95,
        pz = j * size + 2.35
      const d = Math.hypot(px - x, pz - z)
      if (d < best) {
        best = d
        point = { x: px, z: pz, goal: v.south ? 'La Milpa' : 'El Embarcadero' }
      }
    }
  return point
}
