// What has to be in place before the site is published.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { zones } from '../src/home/world.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(root + path, 'utf8')
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1])
const scenery = read('src/home/scenery.ts')
const home = read('src/pages/Home.tsx')

// Matched name by name, as the Linux host does: macOS forgives a wrong capital, production does not.
function published(url) {
  let folder = root + 'public'
  return url.slice(1).split('/').every((part) => {
    const found = readdirSync(folder).includes(part)
    folder += '/' + part
    return found
  })
}

// The items of a list written in a source file, such as `const bottles = [...] as const`.
function list(source, name, item) {
  const body = source.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\](?: as const|\\n)`))
  const items = body ? all(body[1], item) : []
  assert.ok(items.length, `no items found in the list "${name}"`)
  return items
}

test('every model the city places is published, and every published model is placed', () => {
  // The model of each zone is named in the world's measures, the rest where the city is built.
  const placed = [
    ...all(scenery + read('src/home/world.ts'), /(?:name: |pair\(|home\()'([a-z_]+)'/g),
    ...all(scenery, /name: [^\n]*\? '([a-z_]+)'/g),
    ...all(scenery, /name: [^\n]*\? '[a-z_]+' : '([a-z_]+)'/g),
  ]
  const exported = readdirSync(root + 'public/game/home')
    .filter((file) => file.endsWith('.glb'))
    .map((file) => file.slice(0, -4))
  assert.deepEqual([...new Set(placed)].sort(), exported.sort())
})

test('the props, textures, fonts and pictures the home asks for are published', () => {
  const sources = ['src/home/scenery.ts', 'src/home/emblem.ts', 'src/pages/Home.tsx', 'src/pages/Loading.tsx', 'src/pages/home.css']
  const literal = sources.flatMap((path) => all(read(path), /['"](\/game\/[\w/.-]+\.\w+)['"]/g))
  // 'ruin' is painted in code, it has no files.
  const surfaces = all(scenery.match(/type Surface = (.*)/)[1], /'(\w+)'/g).filter((surface) => surface !== 'ruin')
  const urls = [
    ...literal,
    ...surfaces.flatMap((surface) => ['color', 'normal', 'rough'].map((kind) => `/game/home/tex/${surface}_${kind}.webp`)),
    ...list(scenery, 'exhibits', /\['(\w+)',/g).map((piece) => `/game/kukulcan/${piece}.glb`),
    ...list(scenery, 'bottles', /'(\w+)'/g).map((bottle) => `/game/kukulcan/${bottle}.glb`),
    ...list(home, 'bottles', /\['(\w+)',/g).map((bottle) => `/game/kukulcan/detail/${bottle}.webp`),
    ...list(home, 'pieces', /\['(\w+)',/g).map((piece) => `/game/home/nft/${piece}.webp`),
  ]
  assert.deepEqual(urls.filter((url) => !published(url)), [])
})

test('every zone has an address of its own', () => {
  const app = read('src/App.tsx')
  for (const { slug } of zones) assert.ok(app.includes(`path="${slug}"`), slug)
})
