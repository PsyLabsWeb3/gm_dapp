export type Level = 'temple' | 'jungle'
export type Location = { x: number; z: number; yaw: number }
export type Journey = {
  seed: number
  level: Level
  portal: boolean
  temple: Location
  jungle: Location
}
export type Prize = 10 | 25 | 50
export type Ledger = Record<string, { xp: Prize | 20 | 30; claimedBy?: string }>
export const journeyKey = 'gm:kukulcan:viaje:v1'
export const ledgerKey = 'gm:kukulcan:tesoros:v1'
export const start = { x: 0, z: 8.9, yaw: 0 }

function point(p: Location | undefined, fallback: Location) {
  return p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.z) &&
    Number.isFinite(p.yaw) &&
    Math.max(Math.abs(p.x), Math.abs(p.z)) < 1e10
    ? { x: p.x, z: p.z, yaw: p.yaw }
    : { ...fallback }
}

export function restoreJourney(raw: string | null, unlocked: boolean): Journey {
  let data: Partial<Journey> = {}
  try {
    data = JSON.parse(raw || '{}') || {}
  } catch {
    /* Start safely after an interrupted save. */
  }
  const portal = unlocked && data.portal === true
  return {
    seed: Number.isInteger(data.seed) ? data.seed! >>> 0 : Math.floor(Math.random() * 4294967296),
    level: portal && data.level === 'jungle' ? 'jungle' : 'temple',
    portal,
    temple: point(data.temple, start),
    jungle: point(data.jungle, { x: -1.35, z: 6, yaw: 0 }),
  }
}

export function restoreLedger(raw: string | null): Ledger {
  const entries: Ledger = {}
  try {
    for (const [id, item] of Object.entries(JSON.parse(raw || '{}') as Ledger)) {
      if (!/^1:\d+:-?\d+:-?\d+$/.test(id) || !item || ![10, 25, 50].includes(item.xp)) continue
      entries[id] = {
        xp: item.xp,
        claimedBy: typeof item.claimedBy === 'string' ? item.claimedBy : undefined,
      }
    }
  } catch {
    /* Invalid browser data should not prevent loading the temple. */
  }
  return entries
}

export function openTreasure(entries: Ledger, id: string, xp: Prize): Ledger {
  return entries[id] ? entries : { ...entries, [id]: { xp } }
}

export function tally(entries: Ledger) {
  let pending = 0,
    claimed = 0
  for (const item of Object.values(entries)) {
    if (item.claimedBy) claimed += item.xp
    else pending += item.xp
  }
  return { pending, claimed }
}

// A single local snapshot represents the whole batch. No wallet transaction.
export function redeem(entries: Ledger, address?: string): Ledger {
  if (!address || !tally(entries).pending) return entries
  const next = { ...entries }
  for (const [id, item] of Object.entries(entries)) {
    if (!item.claimedBy) next[id] = { xp: item.xp, claimedBy: address.toLowerCase() }
  }
  return next
}
