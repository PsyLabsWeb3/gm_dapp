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

export function trail(x: number, z: number) {
  const north = Math.abs(x - size * sector(x) - 2.3 * Math.sin(z * 0.195))
  const east = Math.abs(z - size * sector(z) - 3.2 * Math.sin(x * 0.15))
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
    return (
      2.8 * Math.sin(x * 0.06 + phase) * Math.cos(z * 0.071) +
      1.8 * Math.sin(z * 0.13 + phase * 0.21) +
      0.63 * Math.cos(x * 0.21 + z * 0.08) +
      0.32 * Math.sin(x * 0.34 - z * 0.21)
    )
  }
  function vertex(x: number, z: number) {
    const i = sector(x),
      j = sector(z),
      landmark = site(seed, i, j)
    if (!landmark) return hills(x, z)
    const cx = i * size + landmark.x,
      cz = j * size + landmark.z
    const flat = hills(cx, cz)
    // Keep the initial approach and its follow camera clear of steep slopes.
    if (!i && !j) {
      const fade = smooth((Math.max(Math.abs(x), Math.abs(z)) - 11) / 5)
      return flat + (hills(x, z) - flat) * fade
    }
    const extent = landmark.xp === 50 ? 8 : 5
    const blend = smooth((Math.max(Math.abs(x - cx), Math.abs(z - cz)) - extent) / (12 - extent))
    return flat + (hills(x, z) - flat) * blend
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
  return { vertex, height }
}
