import { test } from 'node:test'
import assert from 'node:assert/strict'
import { restoreJourney, restoreLedger, openTreasure, tally, redeem } from '../src/game/progress/journey.ts'
import { sector, size, site, surface, randomAt } from '../src/game/scene/generation.ts'

test('Partidas anteriores y datos incompletos empiezan en el templo sin saltarse el cofre', () => {
  for (const raw of [null, '{', 'null', '{"level":"jungle","portal":true}']) {
    assert.equal(restoreJourney(raw, false).level, 'temple')
  }
  assert.equal(restoreJourney(null, true).portal, false)
  const state = restoreJourney('{"level":"jungle","jungle":{"x":1e99,"z":1,"yaw":0}}', true)
  assert.equal(state.level, 'temple')
  assert.deepEqual(state.jungle, { x: -1.35, z: 6, yaw: 0 })
})
test('El viaje de ida y vuelta conserva el mapa y las dos posiciones', () => {
  const save = {
    seed: 8609,
    portal: true,
    level: 'jungle',
    temple: { x: 0.2, z: 2, yaw: 0.4 },
    jungle: { x: -7001, z: 238.2, yaw: 2 },
  }
  for (const level of ['jungle', 'temple', 'jungle']) {
    save.level = level
    assert.deepEqual(restoreJourney(JSON.stringify(save), true), save)
  }
})
test('La misma semilla reproduce el cofre y la rareza al reconstruir un sector', () => {
  const ids = new Set(),
    prizes = new Set()
  for (let i = -14; i <= 14; i++)
    for (let j = -12; j <= 12; j++) {
      const p = site(865, i, j)
      if (!p) continue
      assert.deepEqual(p, site(865, i, j))
      assert(!ids.has(p.id))
      ids.add(p.id)
      prizes.add(p.xp)
      assert.equal(sector(i * size + p.x), i)
      assert.equal(sector(j * size + p.z), j)
    }
  assert.deepEqual(prizes, new Set([10, 25, 50]))
  assert.equal(site(0, 0, 0).xp, 10)
})
test('Suelo continuo en esquinas y bordes lejanos, con alturas iguales a los triángulos', () => {
  const terrain = surface(507)
  const rand = randomAt(77, 19, -18)
  for (let i = -60; i <= 60; i++) {
    const x = (i + 0.5) * size,
      z = (i - 4.5) * size
    for (const [u, v] of [
      [0.25, 0.6],
      [0.71, 0.2],
      [0.5, 0.5],
    ]) {
      const h =
        terrain.vertex(x, z) * (1 - Math.max(u, v)) +
        terrain.vertex(x + 1, z + 1) * Math.min(u, v) +
        terrain.vertex(x + Number(u > v), z + Number(v > u)) * Math.abs(u - v)
      assert(Math.abs(terrain.height(x + u, z + v) - h) < 1e-9)
    }
    const y = terrain.height(x, z)
    for (let k = 0; k < 10; k++)
      assert(Math.abs(terrain.height(x + (rand() - 0.5) * 0.0001, z + (rand() - 0.5) * 0.0001) - y) < 0.001)
  }
})
test('El suelo debajo de cada cofre y de su entrada es plano', () => {
  const terrain = surface(12)
  for (let i = -16; i <= 16; i++) {
    const p = site(12, i, -i)
    if (!p) continue
    const x = i * size + p.x,
      z = -i * size + p.z
    assert.equal(terrain.height(x, z), terrain.height(x + 1, z + 4))
  }
})
test('Cada cofre suma una vez, incluso al recargar, cambiar de dirección o repetir el reclamo', () => {
  let entries = {}
  for (const [i, xp] of [10, 10, 10, 25, 50].entries()) {
    const key = '1:99:' + i + ':-8'
    entries = openTreasure(entries, key, xp)
    assert.equal(openTreasure(entries, key, xp), entries)
  }
  const reload = () => restoreLedger(JSON.stringify(entries))
  entries = reload()
  assert.deepEqual(tally(entries), { pending: 105, claimed: 0 })
  assert.equal(redeem(entries, undefined), entries)
  entries = redeem(entries, '0xAb')
  entries = reload()
  assert.equal(redeem(entries, '0xCd'), entries)
  assert.deepEqual(tally(openTreasure(entries, '1:99:4:-8', 50)), { pending: 0, claimed: 105 })
  entries = openTreasure(entries, '1:99:-3:1', 25)
  assert.deepEqual(tally(entries), { pending: 25, claimed: 105 })
  assert.deepEqual(tally(redeem(entries, '0xCd')), { pending: 0, claimed: 130 })
})
test('Ignorar registros de tesoros dañados o con XP desconocida', () => {
  assert.deepEqual(restoreLedger('null'), {})
  assert.deepEqual(restoreLedger('{"1:2:3:4":{"xp":500},"cofre":{"xp":50}}'), {})
})
