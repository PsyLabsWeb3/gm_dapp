export const bottles = {
  joven: 'Joven',
  colibri: 'Colibrí',
  lagartija: 'Lagartija Verde',
  reposado: 'Reposado',
  pintada: 'Pintada a mano',
  espadin: 'Espadín y Tepeztate',
  violeta: 'Edición Violeta',
}
export const torches = ['estatua', 'pilares', 'terraza'] as const
export type Torch = (typeof torches)[number]
export type Bottle = keyof typeof bottles
export type Target =
  | Torch
  | Bottle
  | 'cofre'
  | 'portal'
  | 'tesoro'
  | 'parcela'
  | 'habitante'
  | 'mazorca'
  | 'remo'
export type Progress = { lit: Torch[]; found: Bottle[] }
export const saveKey = 'gm:kukulcan:templo:v1'
export const rewardKey = (address: string) => saveKey + ':xp:' + address.toLowerCase()
export const unlocked = (state: Progress) => torches.every((id) => state.lit.includes(id))

export function restore(raw: string | null): Progress {
  const empty = { lit: [], found: [] }
  if (!raw) return empty
  try {
    const data = JSON.parse(raw)
    return {
      lit: torches.filter((t) => Array.isArray(data.lit) && data.lit.includes(t)),
      found: (Object.keys(bottles) as Bottle[]).filter(
        (b) => Array.isArray(data.found) && data.found.includes(b),
      ),
    }
  } catch {
    return empty
  }
}

export function discover(state: Progress, id: Target): Progress {
  if (torches.includes(id as Torch) && !state.lit.includes(id as Torch))
    return { ...state, lit: [...state.lit, id as Torch] }
  if (Object.hasOwn(bottles, id) && !state.found.includes(id as Bottle))
    return { ...state, found: [...state.found, id as Bottle] }
  return state
}
export function restart(state: Progress): Progress {
  return { ...state, lit: [] }
}

// For a demo only. No signatures, chain writes or account balances.
export function claim(
  state: Progress,
  address: string | undefined,
  session: Pick<Storage, 'getItem' | 'setItem'>,
) {
  if (!address || !unlocked(state)) return 0
  const key = rewardKey(address)
  if (session.getItem(key) === '100') return 0
  session.setItem(key, '100')
  return 100
}
