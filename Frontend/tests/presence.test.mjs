import test from 'node:test'
import assert from 'node:assert/strict'
import { createFusion, createRealtimeClient } from '@photonengine/fusion-web'
import { ExplorerState } from '../src/game/network/photon.ts'
import { approach, collect, createPresence, jungleSeed } from '../src/game/network/presence.ts'
import { sharedJourney, personalJourney } from '../src/game/network/trip.ts'
import { restoreJourney } from '../src/game/progress/journey.ts'
import { exploration } from '../src/game/progress/atlas.ts'

test('Fusion carga WebAssembly y registra la réplica antes de conectar', async () => {
  const realtime = await createRealtimeClient({
    appId: '00000000-0000-0000-0000-000000000000',
    appVersion: 'test',
  })
  try {
    const fusion = await createFusion({ realtime })
    const spawner = fusion.spawner(ExplorerState)
    assert.equal(spawner.type.ownerMode, 'playerAttached')
    assert.equal(spawner.count, 0)
    fusion.dispose()
  } finally {
    realtime.dispose()
  }
})

test('El mundo común conserva la posición, semilla y niebla de la partida individual', () => {
  const raw = JSON.stringify({ seed: 123, level: 'jungle', portal: true, jungle: { x: 8, z: -40, yaw: 1 } })
  const solo = restoreJourney(raw, true)
  const shared = sharedJourney(solo, null)
  assert.equal(shared.seed, jungleSeed)
  assert.equal(sharedJourney(restoreJourney(null, false), null).seed, shared.seed)
  assert.notEqual(exploration(shared.seed).key, exploration(solo.seed).key)
  shared.jungle = { x: -20, z: 60, yaw: 2 }
  assert.deepEqual(personalJourney(solo, shared), restoreJourney(raw, true))
  assert.deepEqual(sharedJourney(solo, JSON.stringify(shared)), shared)
})

test('El mapa excluye al jugador local, duplicados, desconectados y posiciones inválidas', () => {
  const members = new Map([1, 2, 3, 4, 5].map((id) => [id, { isInactive: id === 3 }]))
  function peer(owner, x = 3) {
    return { object: { owner }, x, z: -11, yaw: 2 }
  }
  const all = [peer(1), peer(2), peer(2), peer(3), peer(4, Infinity), peer(5, NaN), peer(6)]
  const result = collect(1, members, all)
  assert.deepEqual(result, [{ id: 2, x: 3, z: -11, yaw: 2 }])
  members.delete(2)
  assert.deepEqual(collect(1, members, all), [])
})

test('Las actualizaciones del mapa son independientes del render 3D y se limpian al salir', () => {
  const party = createPresence()
  const peer = { id: 2, x: 1, z: -16, yaw: 2 }
  const samples = []
  const off = party.subscribe(() => samples.push(party.read().others[0]?.z))
  party.publish('online', 1, [peer])
  party.publish('online', 1, [{ ...peer }])
  party.publish('online', 1, [{ ...peer, z: -17 }])
  party.publish('retrying')
  off()
  party.publish('solo')
  assert.deepEqual(samples, [-16, -17, undefined])
})

test('Movimiento continuo entre sectores y giro corto al cruzar ±π', () => {
  const point = { x: 15.9, z: 0, yaw: 3.13 }
  const distance = approach(point, { x: 16.1, z: 0, yaw: -3.13 }, 0.06)
  assert(distance > 0 && distance < 0.2)
  assert(point.yaw > 3.13 && point.yaw < 3.16)
  assert.equal(approach(point, { x: 100, z: 0, yaw: 0 }, 0.06), 0)
  assert.equal(point.x, 100)
})
