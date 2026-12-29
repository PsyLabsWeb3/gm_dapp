import {
  createFusion,
  createRealtimeClient,
  defineNetworkType,
  isRealtimeError,
} from '@photonengine/fusion-web'
import type { Location } from '../progress/journey.ts'
import { collect, roomName, roomSize, type Presence } from './presence.ts'

export const ExplorerState = defineNetworkType(
  'GuerreroMaya.Explorer.v1',
  { x: 0, z: 0, yaw: 0 },
  { ownerMode: 'playerAttached' },
)

export async function joinJungle(
  appId: string,
  region: string,
  position: () => Location | undefined,
  party: Presence,
  signal: AbortSignal,
  room = roomName,
) {
  const realtime = await createRealtimeClient({ appId, appVersion: 'gm-selva-1', regionSelection: 'select' })
  const cancel = () => realtime.dispose()
  signal.addEventListener('abort', cancel, { once: true })
  const timeout = setTimeout(cancel, 25000)
  try {
    if (signal.aborted) return
    // Fusion owns a timer separate from the 3D render loop. Opening the map
    // pauses local movement, but incoming snapshots must keep arriving.
    const fusion = await createFusion({ realtime, loop: 'interval', intervalMs: 66 })
    try {
      if (signal.aborted) return
      const players = fusion.spawner(ExplorerState)
      const choose = realtime.availableRegions().then((regions) => {
        const available = regions.map((r) => r.code).sort()
        if (!available.length) throw new Error('Photon no ofrece regiones')
        return realtime.selectRegion(available.includes(region) ? region : available[0])
      })
      await Promise.all([choose, realtime.connect()])
      if (signal.aborted) return
      await realtime.joinOrCreateRoom(room, { maxPlayers: roomSize, playerTtlMs: 0 })
      clearTimeout(timeout)
      if (signal.aborted || !position()) return
      const session = fusion.start()
      const local = players.spawn()
      const me = session.localPlayerId
      function sync() {
        const point = position()
        if (!point || signal.aborted) return
        local.x = point.x
        local.z = point.z
        local.yaw = point.yaw
        party.publish('online', me, collect(me, session.players, players.all()))
      }
      sync()
      fusion.on('update', sync)
      await session.closed
    } finally {
      fusion.dispose()
    }
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', cancel)
    realtime.dispose()
  }
}

export function connectJungle(
  appId: string,
  region: string,
  position: () => Location | undefined,
  party: Presence,
) {
  const controller = new AbortController()
  const { signal } = controller
  let timer: ReturnType<typeof setTimeout>
  let delay = 2000
  async function attempt() {
    let status: 'full' | 'retrying' = 'retrying'
    try {
      await joinJungle(appId, region, position, party, signal)
    } catch (error) {
      if (signal.aborted) return
      if (isRealtimeError(error) && error.code === 'roomFull') status = 'full'
      else if (isRealtimeError(error) && error.code === 'invalidAuthentication') {
        party.publish('unavailable')
        return
      } else console.warn('No se pudo conectar a la selva de Photon', error)
    }
    if (signal.aborted) return
    if (party.read().status === 'online') delay = 2000
    party.publish(status)
    timer = setTimeout(attempt, delay)
    delay = Math.min(delay * 2, 30000)
  }
  void attempt()
  return () => {
    controller.abort()
    clearTimeout(timer)
    party.publish('solo')
  }
}
