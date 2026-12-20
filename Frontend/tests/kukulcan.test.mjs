import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  claim,
  discover,
  restore,
  restart,
  torches,
  bottles,
  unlocked,
} from '../src/game/progress/index.ts'

function orders(list) {
  if (!list.length) return [[]]
  return list.flatMap((item) => orders(list.filter((i) => i !== item)).map((rest) => [item, ...rest]))
}

for (const order of orders(torches))
  test('Cofre · ' + order.join(' / '), () => {
    let state = restore(null)
    for (const id of order) {
      assert.equal(unlocked(state), false)
      state = discover(state, id)
      assert.equal(discover(state, id), state)
      state = restore(JSON.stringify(state))
    }
    assert.equal(unlocked(state), true)
    assert.equal(state.found.length, 0)
  })
test('El guardado ignora datos corruptos, duplicados y claves desconocidas', () => {
  assert.deepEqual(restore('{'), restore(null))
  const p = restore(JSON.stringify({ lit: ['terraza', 'terraza', 'x'], found: ['foo', 'joven', 'joven'] }))
  assert.deepEqual(p, { lit: ['terraza'], found: ['joven'] })
  assert.equal(unlocked(discover(p, 'incorrecto')), false)
  assert.equal(unlocked(restore('{"lit":"terraza,pilares,estatua"}')), false)
})
test('Colección opcional y reinicio', () => {
  let state = restore(null)
  for (const id of Object.keys(bottles)) {
    state = discover(state, id)
    assert.equal(discover(state, id), state)
  }
  assert.equal(unlocked(state), false)
  assert.equal(state.found.length, 7)
  const finished = torches.reduce(discover, state)
  assert.equal(unlocked(finished), true)
  assert.deepEqual(restart(finished), state)
})
test('XP por dirección y por sesión, con y sin colección', () => {
  const store = () => {
    const data = new Map()
    return { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) }
  }
  const session = store()
  const partial = torches.slice(0, 2).reduce(discover, restore(null))
  const full = discover(partial, torches[2])
  assert.equal(claim(partial, '0xa', session), 0)
  assert.equal(claim(full, undefined, session), 0)
  assert.equal(claim(full, '0xA', session), 100)
  assert.equal(claim(restore(JSON.stringify(full)), '0xa', session), 0)
  const collected = Object.keys(bottles).reduce(discover, full)
  assert.equal(claim(collected, '0xa', session), 0)
  assert.equal(claim(collected, '0xB', session), 100)
  assert.equal(claim(full, '0xa', store()), 100)
})
