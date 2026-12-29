import test from 'node:test'
import assert from 'node:assert/strict'
import { site } from '../src/game/scene/generation.ts'
import { tally } from '../src/game/progress/journey.ts'
import { apply, initial, eligible, capacity, growth, clock, rank } from '../src/game/farm/model.ts'
import { nearest, compass, objective } from '../src/game/farm/navigation.ts'
const seed = 23,
  A = '0x' + 'a'.repeat(40),
  B = '0x' + 'b'.repeat(40),
  buy = { type: 'buy', seed }
const start = 1780000000000
const recipe = { kind: 0, rested: false }
const minutes = (n) => 60000 * n

function chests(n, xp = 50) {
  const ledger = {}
  for (let i = 0; Object.keys(ledger).length < n; i++) {
    const s = site(seed, i, 0)
    if (s?.xp === xp) ledger[s.id] = { xp }
  }
  return ledger
}
function game() {
  const w = initial(chests(3))
  apply(w, A, buy, start)
  const f = w.farms[A]
  function act(type, options = {}, time = start) {
    apply(w, A, { type: 'work', revision: f.revision, action: { type, ...options } }, time)
  }
  return { w, f, act }
}
function first() {
  const g = game(),
    { f, act } = g
  act('fight', { win: true })
  act('gather')
  act('tool')
  act('harvest', { index: 0 })
  act('begin', { recipe })
  for (let i = 0; i < 6; i++) act('step', { automatic: false, name: 'Luz' })
  assert.equal(f.lots.length, 1)
  return g
}

test('rare landmarks use the same seeded map as the compass', () => {
  const p = { x: -482, z: 320, yaw: 0 }
  const a = nearest(p, seed, {})
  const sector = (n) => Math.floor((n + 16) / 32)
  const s = site(seed, sector(a.x), sector(a.z))
  assert.equal(s.xp, 50)
  assert.notDeepEqual(nearest(p, seed, { [s.id]: { xp: 50 } }), a)
  assert.equal(compass(p, { x: -482, z: 300 }).angle, 0)
  assert.equal(compass({ ...p, yaw: -Math.PI / 2 }, { x: -470, z: 320 }).angle, 0)
})
test('six uncommon chests, duplicates and forged sites cannot replace three rare chests', () => {
  const w = initial(chests(6, 25))
  assert.equal(tally(w.ledger).pending, 150)
  assert.throws(() => apply(w, A, buy, start))
  const id = Object.keys(chests(1))[0]
  apply(w, '', { type: 'chest', id, xp: 50 }, start)
  assert.throws(() => apply(w, '', { type: 'chest', id, xp: 50 }, start))
  assert.throws(() => apply(w, '', { type: 'chest', id: '1:23:0:0', xp: 50 }, start))
  assert.equal(eligible(w, seed, A).length, 1)
  assert.equal(eligible(w, seed + 1, A).length, 0)
  assert.throws(() => apply(w, '', buy, start))
})
test('purchase consumes exactly three IDs, prefers own receipts and separates owners', () => {
  const w = initial({ ...chests(6), ...chests(2, 10) })
  const ids = Object.keys(w.ledger)
  w.ledger[ids[0]].claimedBy = B
  w.ledger[ids[5]].claimedBy = A
  apply(w, A, buy, start)
  assert.ok(w.farms[A].deed.includes(ids[5]))
  assert.equal(tally(w.ledger).pending, 120)
  assert.throws(() => apply(w, A, buy, start))
  assert.equal(eligible(w, seed, A).length, 2)
  apply(w, B, buy, start)
  assert.equal(new Set([...w.farms[A].deed, ...w.farms[B].deed]).size, 6)
  assert.equal(tally(w.ledger).pending, 20)
  apply(w, A, { type: 'work', revision: 0, action: { type: 'fight', win: true } }, start)
  assert.equal(w.farms[B].free, false)
})
test('full claim before purchase works only for that wallet', () => {
  const w = initial(chests(3))
  apply(w, A, { type: 'claim' }, start)
  assert.throws(() => apply(w, B, buy, start))
  apply(w, A, buy, start)
  assert.deepEqual(tally(w.ledger), { pending: 0, claimed: 150 })
})
test('defeat twice, reload and retry are free, farm actions require victory', () => {
  const { w, f, act } = game()
  act('fight', { win: false })
  act('fight', { win: false })
  assert.throws(() => act('gather'))
  const restored = structuredClone(w)
  apply(restored, A, { type: 'work', revision: 2, action: { type: 'fight', win: true } }, start)
  assert.equal(restored.farms[A].free, true)
  assert.deepEqual(f.deed, restored.farms[A].deed)
  assert.equal(Object.keys(restored.spent).length, 3)
})
test('first lot is immediate, time away grows a new shoot exactly once', () => {
  const { w, f, act } = first()
  assert.equal(f.learned, 6)
  assert.equal(f.lots[0].name, 'Luz')
  assert.equal(f.stock[0], 0)
  act('discover')
  act('plant', { index: 1, kind: 1 })
  assert.equal(growth(f.plots[1], start + minutes(15)), 0.5)
  assert.throws(() => act('harvest', { index: 1 }, start + minutes(29)))
  const revision = f.revision
  act('harvest', { index: 1 }, start + minutes(30))
  assert.throws(() =>
    apply(w, A, { type: 'work', revision, action: { type: 'harvest', index: 1 } }, start + minutes(30)),
  )
  assert.throws(() => act('harvest', { index: 1 }, start + minutes(30)))
  assert.equal(f.stock[1], 1)
  assert.deepEqual(objective(f, start + minutes(30)), ['field', 'Elige una receta'])
})
test('learn before automatic use and craft six upgrades before queueing', () => {
  const { f, act } = first()
  f.stock[0] = 3
  act('begin', { recipe })
  assert.throws(() => act('step', { automatic: true }))
  act('improve')
  act('step', { automatic: true })
  assert.equal(capacity(f), 0)
  for (let i = 1; i <= 5; i++) {
    act('gather', {}, start + minutes(i))
    act('improve')
  }
  assert.equal(capacity(f), 1)
  assert.throws(() => act('order', { recipe, count: 2 }))
  act('order', { recipe, count: 1 }, start + minutes(6))
  act('collect', {}, start + minutes(16))
  assert.equal(f.lots[1].auto, true)
})
test('queue reserves resources, survives downtime and delivers three unique lots in order', () => {
  const { f, act } = first()
  f.lots.push({ ...f.lots[0], id: 2 }, { ...f.lots[0], id: 3 })
  f.machines = 6
  f.stock[0] = 3
  assert.equal(rank(f), 4)
  assert.throws(() => act('order', { recipe, count: 4 }))
  assert.equal(f.stock[0], 3)
  act('order', { recipe, count: 2 })
  act('order', { recipe: { kind: 0, rested: true }, count: 1 })
  assert.equal(f.stock[0], 0)
  assert.equal(f.wood, 2)
  assert.throws(() => act('collect'))
  act('collect', {}, start + minutes(36))
  assert.deepEqual(
    f.lots.slice(3).map((l) => l.date - start),
    [minutes(10), minutes(20), minutes(35)],
  )
  assert.throws(() => act('collect', {}, start + minutes(80)))
  assert.equal(f.lots.length, 6)
})
test('repairable losses preserve crops, freeze only unfinished work, and resume remaining time', () => {
  const { f, act } = first()
  f.lots.push({ ...f.lots[0], id: 2 }, { ...f.lots[0], id: 3 })
  f.stock[0] = 2
  f.machines = 6
  act('plant', { kind: 0, index: 0 })
  act('order', { recipe, count: 2 })
  act('fight', { win: false })
  assert.equal(f.damage, 'Cerca')
  act('repair')
  act('fight', { win: false }, start + minutes(12))
  assert.equal(f.damage, 'Molino')
  act('collect', {}, start + minutes(80))
  assert.equal(f.orders.length, 1)
  assert.equal(f.orders[0].end - clock(f, start + minutes(80)), minutes(8))
  assert.equal(growth(f.plots[0], start + minutes(80)), 1)
  act('gather', {}, start + minutes(80))
  act('repair', {}, start + minutes(80))
  assert.throws(() => act('collect', {}, start + minutes(87)))
  act('collect', {}, start + minutes(88))
  assert.equal(f.orders.length, 0)
  assert.equal(f.lots[4].date, start + minutes(88))
})
test('irrigation is a one-time upgrade for new shoots only', () => {
  const { f, act } = first()
  act('plant', { kind: 0, index: 0 })
  act('irrigation')
  assert.throws(() => act('irrigation'))
  act('plant', { kind: 0, index: 1 })
  assert.equal(growth(f.plots[0], start + minutes(11.25)), 0.75)
  assert.equal(growth(f.plots[1], start + minutes(11.25)), 1)
})
