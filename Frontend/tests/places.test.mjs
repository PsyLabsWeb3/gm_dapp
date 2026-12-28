import test from 'node:test'
import assert from 'node:assert/strict'
import { hear, range } from '../src/home/places.ts'

const fire = [{ kind: 'fire', x: 0, z: 0 }]

test('a fire grows as the visitor approaches and is silent out of range', () => {
  const far = hear(0, range.fire + 1, 0, fire).fire.level
  const mid = hear(0, 5, 0, fire).fire.level
  const close = hear(0, 1, 0, fire).fire.level
  assert.equal(far, 0)
  assert.ok(mid > 0 && close > mid)
})

test('the sea is faint in the city and loud on the bluff, always to the east', () => {
  const city = hear(0, 4, 0, []).sea
  const bluff = hear(47, 4, 0, []).sea
  assert.ok(city.level > 0 && bluff.level > city.level * 4)
  assert.ok(bluff.pan > 0)
  assert.ok(hear(47, 4, Math.PI, []).sea.pan < 0)
})

test('a fire is heard on the side where it burns', () => {
  // Looking north, a fire to the east sounds on the right; turning around moves it to the left.
  assert.ok(hear(-3, 0, 0, fire).fire.pan > 0)
  assert.ok(hear(-3, 0, Math.PI, fire).fire.pan < 0)
})
