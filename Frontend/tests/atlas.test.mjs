import test from 'node:test'
import assert from 'node:assert/strict'
import { exploration, objectives } from '../src/game/progress/atlas.ts'
import { site } from '../src/game/scene/generation.ts'
const seed = 344
const start = { x: -1.35, z: 6 }
const journal = { alfarera: { i: 0, j: 0, picked: [], done: false } }
const contains = (a, name) => a.places.some((p) => p.name === name)
test('El mapa revela el entorno recorrido y conserva lo descubierto después de cruzar varios sectores', () => {
  const map = exploration(seed)
  map.visit(start)
  const initial = map.snapshot({}, {})
  assert(contains(initial, 'La Milpa'))
  assert(!contains(initial, 'El Embarcadero'))
  assert(!contains(initial, 'Templo'))
  map.visit({ x: 0, z: -18 })
  assert(contains(map.snapshot({}, {}), 'El Embarcadero'))
  map.visit({ x: 28, z: -5 })
  map.visit({ x: -5300, z: 3800 })
  const all = map.snapshot({}, {})
  assert(contains(all, 'Templo'))
  for (const p of initial.places) assert(all.places.some((q) => q.x === p.x && q.z === p.z))
  const chest = site(seed, 1, 0)
  assert.equal(chest.xp, 50)
  const opened = map
    .snapshot({ [chest.id]: { xp: 50 } }, {})
    .places.find((p) => p.x === 32 + chest.x && p.z === chest.z)
  assert.equal(opened.opened, true)
})
test('Los destinos en la niebla no descubren aldeas y los objetivos cambian con cada recolección y entrega', () => {
  const map = exploration(seed)
  const [destination] = objectives(seed, journal)
  assert.equal(destination.name, 'Canoero')
  assert(!contains(map.snapshot({}, journal), 'El Embarcadero'))
  const m = { i: 0, j: 0, picked: [], done: false }
  const book = { milpera: m }
  for (let n = 0; n < 3; n++) {
    const remaining = objectives(seed, book)
    assert.equal(remaining.length, 3 - n)
    assert(remaining.every((o) => o.name === 'Mazorca'))
    m.picked.push(n)
  }
  assert.equal(objectives(seed, book)[0].name, 'Milpera')
  m.done = true
  assert.deepEqual(objectives(seed, book), [])
  const complete = { alfarera: { ...journal.alfarera, done: true } }
  assert(contains(map.snapshot({}, complete), 'El Embarcadero'))
})
test('El guardado separa semillas, combina visitas y omite claves dañadas', () => {
  const data = new Map()
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const one = exploration(seed),
    two = exploration(seed)
  one.visit(start)
  one.visit(start)
  one.save(storage)
  two.visit({ x: 50, z: -310 })
  two.save(storage)
  const reloaded = exploration(seed)
  reloaded.merge('{')
  reloaded.merge('["0:NaN",null,{},42,"1:3:4"]')
  reloaded.merge(storage.getItem(reloaded.key))
  assert.equal(reloaded.snapshot({}, {}).samples.length, 2)
  const other = exploration(seed + 1)
  other.merge(storage.getItem(other.key))
  assert.equal(other.snapshot({}, {}).samples.length, 0)
})
test('Los cofres de partidas anteriores revelan su entorno sin inventar un trayecto', () => {
  const map = exploration(seed)
  const chest = site(seed, 1, 0)
  const recovered = map.snapshot(
    { [chest.id]: { xp: 50 }, '1:1:0:0': { xp: 10 }, 'quest:344:alfarera': { xp: 30 } },
    {},
  )
  assert.equal(recovered.samples.length, 1)
  assert(contains(recovered, 'Templo'))
  assert(!contains(recovered, 'La Milpa'))
})
