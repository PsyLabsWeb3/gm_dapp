import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import {
  bank,
  channel,
  deck,
  nearestVillage,
  passable,
  riverPeriod,
  settlement,
  site,
  size,
  surface,
} from '../src/game/scene/generation.ts'
import { riverside } from '../src/game/scene/river.ts'

test('El cauce queda bajo el agua y el puente es continuo al cambiar de sector', () => {
  const terrain = surface(865)
  for (const index of [-124, -1, 0, 1, 146]) {
    const z = index * riverPeriod - 16
    for (let x = -48; x <= 48; x++) {
      assert(terrain.height(x, z) < 0)
      assert.equal(passable(x, z), Math.abs(x - Math.round(x / size) * size) < 1.22)
      for (const side of [-1, 1]) {
        assert(passable(x, z + side * 5))
        assert(terrain.height(x, z + side * 5) > 0)
      }
    }
    for (let dz = -5; dz <= 5; dz += 0.125) {
      const x = index * size + 0.6
      assert.equal(terrain.floor(x, z + dz), deck)
      assert(passable(x, z + dz))
    }
  }
})

test('Los patios y las entradas a los cofres quedan en tierra firme', () => {
  for (const seed of [1, 23, 865, 4294967295]) {
    const terrain = surface(seed)
    for (let i = -14; i <= 14; i++)
      for (let j = -10; j <= 10; j++) {
        const v = settlement(seed, i, j),
          chest = site(seed, i, j)
        if (v) {
          for (const dz of [-6, 2, 6]) {
            assert.equal(terrain.height(i * size + v.side * 11.5, j * size + dz), bank)
          }
        }
        if (!chest) continue
        const x = i * size + chest.x,
          z = j * size + chest.z
        for (const a of [-1, 1]) {
          assert(channel(x, z + a * 4) > 4)
          assert(Math.abs(terrain.height(x, z) - terrain.height(x, z + a * 4)) < 1e-8)
        }
      }
  }
})

test('Se puede localizar una aldea desde ambos lados del primer río y desde puntos lejanos', () => {
  for (let seed = 0; seed < 120; seed++) {
    assert.equal(nearestVillage(seed, -1.35, 6).goal, 'La Milpa')
    assert.equal(nearestVillage(seed, 0, -29).goal, 'El Embarcadero')
    const x = seed * 311,
      z = seed * -479
    const next = nearestVillage(seed, x, z)
    assert(Math.hypot(next.x - x, next.z - z) < 135)
  }
})

test('Las cuatro conversaciones se activan solo de cerca y los accesos al puente quedan libres', () => {
  const shore = riverside()
  try {
    for (const j of [0, -1]) {
      const group = new Group(),
        boxes = []
      const features = shore.build(
        group,
        865,
        0,
        j,
        () => bank,
        (x, y, z, w, d) => boxes.push({ x, z, w, d }),
      )
      const side = settlement(865, 0, j).side
      assert.equal(features.update(1, 0.016, 0, 0), undefined)
      for (const [x, z, role] of [
        [6, 2.35, j ? 'canoero' : 'milpera'],
        [6.6, -4.85, j ? 'tejedor' : 'alfarera'],
      ]) {
        assert.equal(features.update(1, 0.016, side * x, z).role, role)
        assert(
          !boxes.some((b) => Math.abs(b.x - side * x) < b.w / 2 + 0.32 && Math.abs(b.z - z) < b.d / 2 + 0.32),
        )
      }
      for (const box of boxes) assert(Math.abs(box.x) > box.w / 2 + 0.64)
      features.dispose()
    }
  } finally {
    shore.dispose()
  }
})
