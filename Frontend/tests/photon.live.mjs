// Opt-in integration test. Never joins a gameplay room.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { createPresence } from '../src/game/network/presence.ts'
import { joinJungle } from '../src/game/network/photon.ts'

test('Photon Cloud sincroniza dos clientes, un cambio de sector y una salida', async () => {
  const id = process.env.VITE_PHOTON_APP_ID?.trim()
  assert.ok(id, 'Falta VITE_PHOTON_APP_ID en .env.local')
  const region = process.env.VITE_PHOTON_REGION || 'us'
  const room = 'gm-test-' + crypto.randomUUID()
  const clients = [0, 1].map((i) => ({
    party: createPresence(),
    controller: new AbortController(),
    position: { x: 15.8, z: 6 + i, yaw: 1 },
  }))
  const [a, b] = clients
  const sessions = clients.map(({ party, controller, position }) =>
    joinJungle(id, region, () => position, party, controller.signal, room),
  )
  const failure = Promise.race(
    sessions.map((session, i) =>
      session.then(() => {
        if (!clients[i].controller.signal.aborted) throw new Error('Sesión interrumpida')
        return new Promise(() => {})
      }),
    ),
  )
  async function until(condition) {
    const deadline = Date.now() + 30000
    while (!condition()) {
      assert(Date.now() < deadline, 'Tiempo de espera agotado')
      await Promise.race([wait(75), failure])
    }
  }
  try {
    await until(() => clients.every(({ party }) => party.read().others.length === 1))
    assert.equal(a.party.read().others[0].id, b.party.read().me)
    assert.equal(b.party.read().others[0].z, 6)
    a.position.x = 16.25
    await until(() => b.party.read().others[0]?.x === 16.25)
    a.controller.abort()
    await until(() => b.party.read().others.length === 0)
  } finally {
    clients.forEach(({ controller }) => controller.abort())
    await Promise.allSettled(sessions)
  }
})
