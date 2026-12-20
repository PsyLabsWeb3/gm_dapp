import test from 'node:test'
import assert from 'node:assert/strict'
import { floor, walkable } from '../src/game/scene/terrain.ts'

test('Las tres huellas y el descanso coinciden con las alturas del GLB', () => {
  for (const [z, top] of [[-0.5, 0], [-1.1, 0.52], [-1.6, 1.025], [-2.1, 1.505], [-3.25, 1.51], [-5, 1.5]]) {
    for (const x of [-1, 0, 1]) {
      assert.ok(walkable(x, z))
      assert.ok(Math.abs(floor(x, z) - top) < 0.01)
    }
  }
  assert.ok(walkable(1.7, -3.25))
  assert.equal(floor(1.7, -3.25), 1.51)
  assert.equal(floor(2, -1.5), 0)
})

test('Se puede subir y bajar a pie o corriendo sin atravesar el descanso', () => {
  for (const dz of [3.05 / 60, 5.4 * 0.04]) {
    for (const sign of [-1, 1]) {
      const start = sign === -1 ? 0 : -6
      for (let z = start; z >= -6 && z <= 0; z += dz * sign) {
        assert.ok(walkable(0, z))
        if (z <= -1.95) assert.ok(floor(0, z) >= 1.5)
        assert.ok(Math.abs(floor(0, z) - floor(0, z + sign * dz)) < 0.36)
      }
    }
  }
})

test('Los bordes contienen la cápsula y dejan libre el suelo junto a la escalera', () => {
  for (const side of [-1, 1]) {
    assert.equal(walkable(side * 1.4, -1.5), false)
    assert.equal(walkable(side * 2, -1.5), true)
    assert.equal(walkable(side * 2, -2.35), false)
    assert.equal(walkable(side * 2, -3), true)
    assert.equal(walkable(side * 2.5, -3), false)
    assert.equal(walkable(side * 3, -3), true)
    assert.equal(walkable(side * 3, -5), false)
    assert.equal(walkable(side * 3, -5.5), true)
  }
})
