import { openTreasure, redeem, type Ledger, type Prize } from '../progress/journey.ts'
import { advance, quests, type Journal, type QuestAction } from '../progress/quests.ts'
import { site } from '../scene/generation.ts'

export const agaves = ['Espadín', 'Barril', 'Cuishe', 'Tobalá', 'Tepeztate', 'Jabalí'] as const
// Regional examples from Appendix A of the source linked in the field guide.
export const botany = [
  ['Agave angustifolia', 'El Espadín es uno de los magueyes más cultivados para mezcal en México.'],
  [
    'Agave karwinskii',
    'Barril también es un nombre de maguey. En una etiqueta puede indicar la planta, además de nombrar un recipiente.',
  ],
  [
    'Agave karwinskii',
    'Cuishe y Barril pueden pertenecer a la misma especie. Sus nombres locales ayudan a distinguirlos.',
  ],
  ['Agave potatorum', 'El Tobalá crece en zonas altas de Oaxaca y en el valle de Tehuacán, en Puebla.'],
  [
    'Agave marmorata',
    'Un Tepeztate puede tardar más de dos décadas en madurar. Busca su nombre en el ensamble del templo.',
  ],
  [
    'Agave convallis',
    'Algunos magueyes llamados Jabalí también han servido para fabricar cuerdas con sus fibras.',
  ],
]
export const minutes = [15, 30, 60, 120, 240, 360]
export const stages = ['Jima', 'Cocción', 'Molienda', 'Fermentación', 'Destilación', 'Embotellado']
export const ranks = ['Aprendiz', 'Artesano', 'Mezcalero', 'Maestro mezcalero', 'Maestro ancestral']
export const classes = ['Joven', 'Reposado'] as const
export type Recipe = { kind: number; rested: boolean }
export type Lot = Recipe & { name: string; id: number; date: number; auto: boolean }
type Order = Recipe & { start: number; end: number }
export type Crop = { kind: number; at: number; irrigated?: boolean }
export type Farm = {
  deed: string[]
  acquired: number
  free: boolean
  revision: number
  wood: number
  stone: number
  supplies: number
  tool: boolean
  irrigation?: boolean
  plots: (Crop | null)[]
  stock: number[]
  known: number
  batch: (Recipe & { step: number }) | null
  learned: number
  machines: number
  orders: Order[]
  lots: Lot[]
  damage: null | 'Cerca' | 'Molino'
  stopped: number
  defenses: number
}
export type World = {
  ledger: Ledger
  journals?: Record<number, Journal>
  farms: Record<string, Farm>
  spent: Record<string, string>
  version: number
}
export function initial(ledger: Ledger): World {
  return { ledger, farms: {}, spent: {}, version: 0 }
}
export function eligible(w: World, seed: number, owner: string) {
  const result: string[] = []
  for (const [id, item] of Object.entries(w.ledger)) {
    if (item.xp !== 50 || w.spent[id] || (item.claimedBy && item.claimedBy.toLowerCase() !== owner)) continue
    const [, , i, j] = id.split(':')
    const place = site(seed, +i, +j)
    if (place?.id === id && place.xp === 50) result.push(id)
  }
  return result.sort((a, b) => Number(!!w.ledger[b].claimedBy) - Number(!!w.ledger[a].claimedBy))
}
export const growthTime = (p: Crop) => minutes[p.kind] * 60000 * (p.irrigated ? 0.75 : 1)
export function growth(plot: Crop, now: number) {
  return Math.max(0, Math.min(1, (now - plot.at) / growthTime(plot)))
}
export function rank(f: Farm) {
  return !f.lots.length ? 0 : f.machines < 3 ? 1 : f.machines < 6 ? 2 : f.lots.length < 3 ? 3 : 4
}
export const capacity = (f: Farm) => (rank(f) === 4 ? 3 : rank(f) === 3 ? 1 : 0)
export function duration(r: Recipe) {
  return (r.rested ? 15 : 10) * 60000
}
export function clock(f: Farm, now: number) {
  return f.damage === 'Molino' ? f.stopped : now
}
export function orderProblem(f: Farm, r: Recipe, n: number) {
  if (!f.free || !capacity(f)) return 'Instala las seis mejoras.'
  if (f.damage === 'Molino') return 'Repara el molino.'
  if (!Number.isInteger(n) || n < 1 || n + f.orders.length > capacity(f)) return 'Sin espacio en la cola.'
  if (!(f.stock[r.kind] >= n)) return 'Faltan piñas de ' + agaves[r.kind] + '.'
  if (r.rested && f.wood < n) return 'Necesitas una rama por lote reposado.'
  return ''
}
export type Work =
  | { type: 'fight'; win: boolean }
  | { type: 'gather' | 'irrigation' | 'tool' | 'improve' | 'repair' | 'discover' | 'collect' }
  | { type: 'plant'; index: number; kind: number }
  | { type: 'harvest'; index: number }
  | { type: 'begin'; recipe: Recipe }
  | { type: 'step'; automatic: boolean; name?: string }
  | { type: 'order'; recipe: Recipe; count: number }
  | { type: 'label'; id: number; name: string }
export type Action =
  | QuestAction
  | { type: 'buy'; seed: number }
  | { type: 'claim' }
  | { type: 'chest'; id: string; xp: Prize }
  | { type: 'work'; revision: number; action: Work }
export class RuleError extends Error {}
function check(value: unknown, error = 'Acción no disponible'): asserts value {
  if (!value) throw new RuleError(error)
}
function pay(f: Farm, wood: number, stone: number) {
  check(f.wood >= wood && f.stone >= stone, 'Faltan materiales. Busca el depósito de suministros.')
  f.wood -= wood
  f.stone -= stone
}
function finish(f: Farm, r: Recipe, now: number, auto: boolean) {
  const id = f.lots.length + 1
  f.lots.push({
    kind: r.kind,
    rested: r.rested,
    id,
    name: 'Cosecha ' + String(id).padStart(2, '0'),
    date: now,
    auto,
  })
}
function work(f: Farm, a: Work, now: number) {
  if (a.type === 'fight') {
    if (!f.free) {
      f.free = a.win
      return
    }
    check(f.lots.length && !f.damage)
    if (a.win) {
      f.wood += 4
      f.stone += 3
    } else {
      f.damage = f.defenses % 2 === 0 ? 'Cerca' : 'Molino'
      f.stopped = now
    }
    f.defenses++
    return
  }
  check(f.free)
  switch (a.type) {
    case 'gather':
      check(f.supplies <= now, 'El depósito aún se está renovando.')
      f.wood += 5
      f.stone += 3
      f.supplies = now + 45000
      break
    case 'tool':
      check(!f.tool)
      pay(f, 2, 1)
      f.tool = true
      break
    case 'irrigation':
      check(f.lots.length && !f.irrigation)
      pay(f, 3, 2)
      f.irrigation = true
      break
    case 'discover':
      check(f.known < agaves.length && f.lots.length >= f.known)
      pay(f, 1, 1)
      f.known++
      break
    case 'plant':
      check(f.plots[a.index] === null && Number.isInteger(a.kind) && a.kind >= 0 && a.kind < f.known)
      f.plots[a.index] = { kind: a.kind, at: now, irrigated: !!f.irrigation }
      break
    case 'harvest': {
      const p = f.plots[a.index]
      check(p && f.tool && growth(p, now) >= 1)
      f.stock[p.kind]++
      f.plots[a.index] = null
      break
    }
    case 'begin': {
      const { kind, rested } = a.recipe
      check(!f.batch && f.stock[kind] > 0)
      if (rested) pay(f, 1, 0)
      f.stock[kind]--
      f.batch = { kind, rested, step: 0 }
      break
    }
    case 'step': {
      const b = f.batch
      check(b && (!a.automatic || b.step < f.machines))
      check(b.step !== 2 || f.damage !== 'Molino', 'Repara el molino.')
      b.step++
      f.learned = Math.max(f.learned, b.step)
      if (b.step === stages.length) {
        finish(f, b, now, false)
        if (a.name?.trim()) f.lots.at(-1)!.name = a.name.trim().slice(0, 32)
        f.batch = null
      }
      break
    }
    case 'improve':
      check(f.machines < f.learned && f.machines < stages.length)
      pay(f, 2, 1)
      f.machines++
      break
    case 'order': {
      const reason = orderProblem(f, a.recipe, a.count)
      check(!reason, reason)
      const { kind, rested } = a.recipe
      f.stock[kind] -= a.count
      if (rested) pay(f, a.count, 0)
      let start = Math.max(now, f.orders.at(-1)?.end ?? 0)
      for (let i = 0; i < a.count; i++) {
        const end = start + duration(a.recipe)
        f.orders.push({ kind, rested, start, end })
        start = end
      }
      break
    }
    case 'collect':
      check(f.orders[0]?.end <= clock(f, now), 'Todavía no hay entregas.')
      while (f.orders[0]?.end <= clock(f, now)) {
        const order = f.orders.shift()!
        finish(f, order, order.end, true)
      }
      break
    case 'label': {
      const lot = f.lots.find((l) => l.id === a.id)
      check(lot && a.name.trim())
      lot.name = a.name.trim().slice(0, 32)
      break
    }
    case 'repair':
      check(f.damage)
      pay(f, 2, 1)
      if (f.damage === 'Molino') {
        const lapse = Math.max(0, now - f.stopped)
        for (const o of f.orders)
          if (o.end > f.stopped) {
            o.start += lapse
            o.end += lapse
          }
      }
      f.damage = null
      f.stopped = 0
      break
  }
}
// Called on the private snapshot read inside one IndexedDB transaction.
export function apply(w: World, address: string, a: Action, now: number) {
  const owner = address.toLowerCase()
  if (a.type === 'quest') {
    const book = w.journals?.[a.seed] ?? {}
    const next = advance(book, a)
    const key = 'quest:' + a.seed + ':' + a.role
    check(next && !w.ledger[key], 'El encargo cambió. Revisa tus misiones.')
    w.journals = { ...w.journals, [a.seed]: { ...book, [a.role]: next } }
    if (next.done) w.ledger = { ...w.ledger, [key]: { xp: quests[a.role].xp } }
  } else if (a.type === 'chest') {
    const [_, s, x, z] = a.id.split(':')
    const place = site(+s, +x, +z)
    check(
      _ === '1' && place?.id === a.id && place.xp === a.xp && !w.ledger[a.id],
      'Cofre ya registrado o inválido.',
    )
    w.ledger = openTreasure(w.ledger, a.id, a.xp)
  } else {
    check(/^0x[0-9a-f]{40}$/.test(owner), 'Conecta tu wallet.')
    const f = w.farms[owner]
    if (a.type === 'claim') w.ledger = redeem(w.ledger, owner)
    else if (a.type === 'buy') {
      check(!f, 'Ya tienes una parcela.')
      const deed = eligible(w, a.seed, owner).slice(0, 3)
      check(deed.length === 3, 'Necesitas tres cofres raros de esta selva.')
      for (const id of deed) {
        w.ledger[id].claimedBy = owner
        w.spent[id] = owner
      }
      w.farms[owner] = {
        deed,
        acquired: now,
        free: false,
        revision: 0,
        wood: 0,
        stone: 0,
        supplies: 0,
        tool: false,
        plots: [{ kind: 0, at: now - 900000 }, null, null, null, null, null],
        stock: agaves.map(() => 0),
        known: 1,
        batch: null,
        learned: 0,
        machines: 0,
        orders: [],
        lots: [],
        damage: null,
        stopped: 0,
        defenses: 0,
      }
    } else {
      check(f && a.revision === f.revision, 'La parcela cambió. Comprueba el avance y reintenta.')
      work(f, a.action, now)
      f.revision++
    }
  }
  w.version++
  return w
}

export function units(n: number, label: string) {
  return n + ' ' + label + (n === 1 ? '' : 's')
}
export function wait(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return (
    (s >= 3600 ? Math.floor(s / 3600) + ' h ' : '') +
    (s >= 60 ? (Math.floor(s / 60) % 60) + ' min ' : '') +
    (s % 60) +
    ' s'
  )
}
export const title = (r: Recipe) => agaves[r.kind] + ' · ' + classes[Number(r.rested)]
