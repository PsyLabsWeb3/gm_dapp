import type { Ledger, Location } from '../progress/journey.ts'
import { site, sector, size } from '../scene/generation.ts'
import { growth, type Farm } from './model.ts'
export const gate = { x: 2.35, z: 3.8 }
export function compass(p: Location, target: { x: number; z: number }) {
  const dx = target.x - p.x,
    dz = target.z - p.z
  return { distance: Math.round(Math.hypot(dx, dz)), angle: Math.atan2(dx, -dz) + p.yaw }
}
export function nearest(p: Location, seed: number, ledger: Ledger) {
  const x = sector(p.x),
    z = sector(p.z)
  let best = Infinity,
    result
  for (let r = 0; r <= 20; r++) {
    for (let i = x - r; i <= x + r; i++)
      for (let j = z - r; j <= z + r; j++) {
        if (Math.max(Math.abs(i - x), Math.abs(j - z)) !== r) continue
        const s = site(seed, i, j)
        if (s?.xp !== 50 || ledger[s.id]) continue
        const point = { x: i * size + s.x, z: j * size + s.z }
        const d = Math.hypot(p.x - point.x, p.z - point.z)
        if (d < best) {
          best = d
          result = point
        }
      }
    if (best < (r + 0.5) * size - 4) break
  }
  return result
}
export const stations = {
  gather: [-5, 6, 'Suministros'],
  workshop: [-8, 2, 'Taller'],
  field: [-6, -3, 'Agaves'],
  oven: [-3, -8, 'Horno'],
  mill: [1, -8, 'Molino'],
  vat: [5, -7, 'Tina'],
  still: [8, -3, 'Alambique'],
  cellar: [8, 2, 'Bodega'],
  exit: [0, 10, 'Selva'],
} as const
export type Station = keyof typeof stations
export const stationIds = Object.keys(stations) as Station[]
export const route: Station[] = ['field', 'oven', 'mill', 'vat', 'still', 'cellar']
export type Panel =
  | Station
  | 'land'
  | 'welcome'
  | 'won'
  | 'lost'
  | 'saved'
  | 'damaged'
  | 'book'
  | 'lots'
  | 'queue'
  | 'guide'
export type Strike = 'attack' | 'dodge' | 'wind'
export type Duel = {
  hp: number
  foe: number
  wind: number
  attack: number
  dodge: number
  message: string
}
export type Marker = ReturnType<typeof compass> & { goal: string }
export function objective(f: Farm, now: number): [Station, string] {
  if (f.damage)
    return f.wood < 2 || f.stone < 1
      ? ['gather', 'Reúne materiales']
      : ['workshop', 'Repara ' + (f.damage === 'Cerca' ? 'la cerca' : 'el molino')]
  if (!f.tool)
    return f.wood < 2 || f.stone < 1 ? ['gather', 'Recoge ramas y piedra'] : ['workshop', 'Fabrica una coa']
  if (f.batch)
    return [
      route[f.batch.step],
      [
        'Jima la piña',
        'Visita el horno',
        'Muele el agave',
        'Revisa la tina',
        'Ve al alambique',
        'Etiqueta tu lote',
      ][f.batch.step],
    ]
  if (f.orders[0]?.end <= now) return ['cellar', 'Recoge tu producción']
  if (f.stock.some(Boolean)) return ['field', 'Elige una receta']
  if (f.plots.some((p) => p && growth(p, now) >= 1)) return ['field', 'Cosecha un agave']
  if (f.known <= f.lots.length && f.known < 6)
    return !f.wood || !f.stone ? ['gather', 'Reúne materiales'] : ['workshop', 'Descubre otra variedad']
  if (f.plots.includes(null)) return ['field', 'Planta un hijuelo']
  if (f.machines < f.learned)
    return f.wood < 2 || !f.stone ? ['gather', 'Reúne materiales'] : ['workshop', 'Mejora una estación']
  return ['cellar', 'Consulta tus lotes']
}
