import * as T from 'three'
import type { Farm } from '../farm/model'
import {
  objective,
  compass,
  stations,
  type Marker,
  type Station,
  type Duel,
  type Panel,
} from '../farm/navigation'
import type { createLocomotion } from './locomotion'
import type { controls } from '../input'
import { clearing } from './clearing'
import { encounter } from './nahual'

export type FarmEvents = {
  farm: () => Farm | undefined
  account: () => string
  inside: (value: boolean) => void
  panel: (panel: Panel) => void
  exitFarm: () => void
  nearStation: (key: Station | null) => void
  duel: (value: Duel | null) => void
  result: (win: boolean, revision: number) => void
  marker: (value: Marker | null) => void
  notice: (message: string) => void
}
export function hacienda(
  assets: Map<string, T.Group>,
  mobile: boolean,
  player: T.Group,
  motion: ReturnType<typeof createLocomotion>,
  input: ReturnType<typeof controls>,
  events: FarmEvents,
) {
  const world = clearing(assets, mobile)
  const p = player.position
  let remaining = 0,
    next = 0,
    revision = -1
  let current: Station | null = null
  const battle = encounter(
    world.scene,
    player,
    motion,
    (win) => {
      events.result(win, revision)
      schedule()
    },
    events.duel,
  )
  function schedule() {
    remaining = 240 + Math.random() * 180
  }
  function spawn() {
    p.set(0, 0, 4.1)
    player.rotation.set(0, Math.PI, 0)
    input.yaw = 0
    input.pitch = 0.29
    motion.reset(player.rotation.y)
    input.reset()
  }
  // Only the owner reuses this position. Combat always starts at the safe entrance.
  function positionKey() {
    return 'gm:kukulcan:posicion:v1:' + events.account()
  }
  function savePosition() {
    if (!events.farm()?.free || battle.active) return
    try {
      localStorage.setItem(positionKey(), JSON.stringify([p.x, p.z, input.yaw]))
    } catch {
      /* optional checkpoint */
    }
  }
  function resume() {
    spawn()
    if (!events.farm()?.free) return
    try {
      const values = JSON.parse(localStorage.getItem(positionKey()) || 'null')
      if (!Array.isArray(values) || values.length !== 3 || !values.every(Number.isFinite)) return
      const [x, z, yaw] = values
      move(x, z)
      input.yaw = yaw
      player.rotation.y = yaw + Math.PI
      motion.reset(player.rotation.y)
    } catch {
      /* use entrance */
    }
  }
  function begin() {
    const f = events.farm()
    if (!f || battle.active || f.damage || (f.free && !f.lots.length)) return
    spawn()
    revision = f.revision
    current = null
    events.nearStation(null)
    events.marker(null)
    battle.start(f.free)
  }
  function reset() {
    battle.reset()
    current = null
    events.nearStation(null)
    events.marker(null)
    schedule()
    next = 0
  }
  function move(x: number, z: number) {
    if (Math.max(Math.abs(x), Math.abs(z)) > 10.1 || (battle.active && Math.hypot(x, z) > 4.5)) return
    for (const b of world.obstacles) {
      if (x > b.min.x - 0.29 && x < b.max.x + 0.29 && z > b.min.z - 0.29 && z < b.max.z + 0.29) return
    }
    p.set(x, 0, z)
  }
  function animate(t: number, dt: number) {
    const f = events.farm()
    if (!f) return
    const now = Date.now()
    if (battle.active && f.revision !== revision) {
      reset()
      events.panel('welcome')
      events.notice('La parcela cambió en otra pestaña.')
      return
    }
    if (f.free && f.lots.length && !f.damage && !battle.active) {
      remaining -= dt
      if (remaining <= 0) begin()
      else if (remaining < 12 && remaining + dt >= 12)
        events.notice('¡Se acerca un nahual! Prepárate para defender la parcela.')
    }
    const [goal, title] = objective(f, now)
    const station = world.animate(f, t, now, p, goal, battle.active || !f.free)
    if (battle.active) {
      battle.tick(dt, move)
      return
    }
    const near = f.free ? station : null
    if (current !== near) {
      current = near
      events.nearStation(near)
    }
    if (t >= next) {
      const [x, z] = stations[goal]
      events.marker(
        f.free
          ? {
              ...compass({ x: p.x, z: p.z, yaw: input.yaw }, { x, z }),
              goal: remaining < 12 ? 'Ataque en ' + Math.ceil(remaining) + ' s' : title,
            }
          : null,
      )
      next = t + 0.14
    }
  }
  function visit(s: Station) {
    if (battle.active || !events.farm()?.free) return
    const [x, z] = stations[s],
      a = Math.atan2(x, z)
    move(x - 3.16 * Math.sin(a), z - 3.16 * Math.cos(a))
    player.rotation.y = a
    input.yaw = a - Math.PI
    input.pitch = 0.24
    motion.reset(a)
    current = s
    events.nearStation(s)
    events.panel(s)
  }
  return {
    world,
    battle,
    begin,
    visit,
    resume,
    savePosition,
    reset,
    move,
    animate,
    act() {
      if (battle.active) return
      if (!events.farm()?.free) events.panel('welcome')
      else if (current === 'exit') events.exitFarm()
      else if (current) events.panel(current)
    },
  }
}
