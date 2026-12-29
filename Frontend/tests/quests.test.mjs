import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, apply, eligible, RuleError } from '../src/game/farm/model.ts'
import { tally } from '../src/game/progress/journey.ts'
import { hostPoint, pickups, recipient, roles, southern, questGoal } from '../src/game/progress/quests.ts'
import { passable, settlement } from '../src/game/scene/generation.ts'

const seed = 865
const owner = '0x' + 'b'.repeat(40)
const origin = (role) => ({ i: 0, j: southern(role) ? 0 : -1, role })
function talk(role, step, host = origin(role)) {
  return { type: 'quest', role, step, seed, host, position: hostPoint(seed, host) }
}
const pick = ({ role, index, x, z }) => ({
  type: 'quest',
  step: 'pick',
  seed,
  role,
  index,
  position: { x, z },
})

test('La milpera pide tres mazorcas diferentes y paga solo al entregarlas', () => {
  let w = initial({})
  const run = (a) => apply(w, '', a, 1)
  const accept = talk('milpera', 'accept'),
    deliver = talk('milpera', 'deliver')
  assert.throws(() => run(deliver), RuleError)
  assert.throws(() => run({ ...accept, position: { x: 0, z: 0 } }), RuleError)
  run(accept)
  const items = pickups(seed, 'milpera', w.journals[seed].milpera)
  assert.equal(items.length, 3)
  assert.throws(() => run({ ...pick(items[0]), position: { x: 0, z: 0 } }), RuleError)
  run(pick(items[2]))
  w = JSON.parse(JSON.stringify(w))
  assert.throws(() => run(pick(items[2])), RuleError)
  run(pick(items[0]))
  assert.throws(() => run(deliver), RuleError)
  run(pick(items[1]))
  assert.equal(tally(w.ledger).pending, 0)
  run(deliver)
  assert.equal(tally(w.ledger).pending, 25)
  assert.throws(() => run(accept), RuleError)
  assert.throws(() => run(deliver), RuleError)
})

test('Los envíos señalan el puente y se entregan únicamente al destinatario de esa aldea', () => {
  const w = initial({})
  for (const role of ['tejedor', 'alfarera']) {
    const a = talk(role, 'accept')
    apply(w, '', a, 0)
    const m = w.journals[seed][role],
      target = recipient(seed, role, m)
    assert.equal(questGoal(seed, role, m, a.position).goal, 'Puente')
    assert.equal(questGoal(seed, role, m, { x: 0, z: -16 }).goal, 'Puente')
    assert.notEqual(target.j, m.j)
    assert.throws(() => apply(w, '', talk(role, 'deliver'), 0), RuleError)
    assert.throws(() => apply(w, '', talk(role, 'deliver', { ...target, i: 6 }), 0), RuleError)
    apply(w, '', talk(role, 'deliver', target), 0)
  }
  assert.equal(tally(w.ledger).pending, 55)
})

test('Cuatro encargos simultáneos dan 100 XP una vez y no sirven de cofres raros', () => {
  const w = initial({ '1:865:0:0': { xp: 10 } })
  for (const role of roles) apply(w, '', talk(role, 'accept'), 0)
  for (const role of roles) {
    const m = w.journals[seed][role]
    for (const item of pickups(seed, role, m)) apply(w, '', pick(item), 0)
    const give = talk(role, 'deliver', recipient(seed, role, m))
    apply(w, '', give, 0)
    assert.throws(() => apply(w, '', give, 0), RuleError)
  }
  assert.deepEqual(tally(w.ledger), { pending: 110, claimed: 0 })
  assert.deepEqual(eligible(w, seed, owner), [])
  assert.throws(() => apply(w, owner, { type: 'buy', seed }, 0), RuleError)
  for (let i = 0; i < 2; i++) apply(w, owner, { type: 'claim' }, 0)
  assert.deepEqual(tally(w.ledger), { pending: 0, claimed: 110 })
  assert.throws(() => apply(w, '', talk('canoero', 'accept'), 0), RuleError)
})

test('Las aldeas lejanas tienen destinatario y objetos en tierra firme', () => {
  for (let i = -18; i <= 18; i++)
    for (let j = -10; j <= 10; j++) {
      const v = settlement(seed, i, j)
      if (!v) continue
      for (const role of roles.filter((k) => southern(k) === v.south)) {
        const m = { i, j, picked: [], done: false }
        const to = recipient(seed, role, m)
        assert(hostPoint(seed, to))
        assert(Math.abs(to.i - i) <= 3)
        for (const item of pickups(seed, role, m)) assert(passable(item.x, item.z))
      }
    }
})
