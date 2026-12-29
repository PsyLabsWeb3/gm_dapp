import test from 'node:test'
import assert from 'node:assert/strict'
import { braziers, buildings, cliffEdge, footprint, height, lookout, nearby, paved, plaza, rampart, roads, seaLevel, shore, signSpots, spawn, walkable, zones } from '../src/home/world.ts'

test('every zone is reachable on flat ground and answers to E', () => {
  for (const { id, spot, arrive } of zones) {
    assert.equal(nearby(spot.x, spot.z), id)
    for (const point of [spot, arrive]) assert.ok(Math.abs(height(point.x, point.z)) < 0.001, `zone ${id}`)
  }
  assert.equal(nearby(spawn.x, spawn.z), 0)
})

test('the game can be entered well before the temple stairs', () => {
  const game = zones.find((zone) => zone.slug === 'game')
  assert.equal(nearby(0, -14), game.id)
  assert.equal(nearby(game.arrive.x, game.arrive.z), game.id)
})

test('steps sound of stone on the plaza and roads, of earth beside them', () => {
  assert.ok(paved(plaza.x, plaza.z))
  for (const end of roads) assert.ok(paved((plaza.x + end.x) / 2, (plaza.z + end.z) / 2))
  assert.equal(paved(9, 30), false)
})

test('roads lead only to what can be used, so the lookout is left to be found', () => {
  assert.equal(roads.length, zones.filter((zone) => zone.site.clear).length + 1)
  assert.equal(paved(lookout.x, lookout.z), false)
  assert.equal(paved(lookout.x - 15, lookout.z), false)
})

test('fires stand in mirrored pairs off the paving', () => {
  const mirrored = (points) => {
    for (const [x, z] of points) assert.ok(points.some(([a, b]) => Math.abs(a + x) < 1e-6 && Math.abs(b - z) < 1e-6), `${x}, ${z}`)
  }
  const city = braziers.filter(([x]) => Math.abs(x) < 20)
  assert.equal(city.length, 12)
  mirrored(city)
  for (const [x, z] of braziers) assert.equal(paved(x, z), false, `${x}, ${z}`)
})

test('every name stela stands on the same side of its road, well apart from the others', () => {
  const signs = signSpots()
  for (const sign of signs) {
    const { spot } = zones.find((zone) => zone.label === sign.label)
    const turned = (spot.x - plaza.x) * (sign.z - plaza.z) - (spot.z - plaza.z) * (sign.x - plaza.x)
    assert.ok(turned < 0, sign.label)
    for (const other of signs) {
      if (other !== sign) assert.ok(Math.hypot(other.x - sign.x, other.z - sign.z) > 8, `${sign.label}, ${other.label}`)
    }
  }
})

test('the walls and the parapet close the city', () => {
  assert.ok(walkable(lookout.x, lookout.z, []))
  assert.ok(walkable(-50, -58, []))
  // The balcony is the only place to step past the parapet.
  assert.ok(walkable(51.5, 4, []))
  assert.equal(height(51.5, 4), 0)
  assert.equal(walkable(48, 12, []), false)
  assert.equal(walkable(53, 4, []), false)
  assert.equal(walkable(rampart.west, 4, []), false)
  assert.equal(walkable(0, rampart.north, []), false)
  assert.equal(walkable(0, rampart.south, []), false)
})

test('the bluff drops from the city to a beach that runs into the sea', () => {
  for (let z = -55; z <= 55; z += 5) {
    assert.ok(cliffEdge(z) > 48.5, 'the parapet stands on firm ground at ' + z)
    assert.ok(Math.abs(height(47, z)) < 0.001)
    assert.ok(height(cliffEdge(z) + 8, z) > seaLevel)
    assert.ok(height(cliffEdge(z) + shore + 6, z) < seaLevel)
  }
})

test('the visitor walks right up to the face of each building, turned or not', () => {
  const built = zones.flatMap(({ slug, site }) => buildings[slug].solid.map((solid) => footprint(site, solid)))
  // Meters from the middle of each building to the face that looks at the plaza.
  const faces = { game: 14.5, tokenomics: 3.85, collections: 3.3, mint: 1.15, mezcal: 2.5 }
  for (const { id, slug, site, spot, arrive } of zones.filter((zone) => zone.site.clear)) {
    assert.ok(walkable(spot.x, spot.z, built), `${slug}: the place where E works is blocked`)
    let { x, z } = arrive
    const length = Math.hypot(site.x - x, site.z - z)
    const step = { x: (site.x - x) / length * 0.02, z: (site.z - z) / length * 0.02 }
    while (walkable(x + step.x, z + step.z, built)) {
      x += step.x
      z += step.z
    }
    assert.equal(nearby(x, z), id, `${slug}: E stops answering at the face`)
    const stopped = Math.hypot(x - site.x, z - site.z)
    assert.ok(Math.abs(stopped - faces[slug] - 0.4) < 0.1, `${slug}: stops ${stopped.toFixed(2)} m from the middle`)
  }
})

test('footprints follow the building rotation and block the player', () => {
  const box = footprint({ x: 10, z: 0, turn: Math.PI / 2 }, [0, 2, 6, 2])
  // A quarter turn lays its six meters of width from north to south, at x = 12.
  assert.equal(walkable(12, 0, [box]), false)
  assert.equal(walkable(12, 2.8, [box]), false)
  assert.equal(walkable(12, -2.8, [box]), false)
  assert.ok(walkable(9, 0, [box]))
  assert.ok(walkable(14, 0, [box]))
  assert.ok(walkable(12, 4, [box]))
  assert.equal(walkable(80, 0, []), false)
})
