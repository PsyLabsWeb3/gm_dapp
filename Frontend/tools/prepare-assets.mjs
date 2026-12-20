// Run in a separate build directory with @gltf-transform/{core,extensions,functions} 4,
// sharp 0.34 and meshoptimizer 0.25. Originals remain unchanged.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { simplify, prune, dedup, textureCompress, getBounds } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { readdirSync, mkdirSync, statSync } from 'node:fs'
import { resolve, basename } from 'node:path'
const [source, out, hero] = process.argv.slice(2)
const files = readdirSync(source, { recursive: true }).filter(
  (x) => x.endsWith('.glb') && !basename(x).startsWith('._'),
)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
await MeshoptSimplifier.ready
mkdirSync(out, { recursive: true })
const entries = hero
  ? { kukulcan: hero }
  : {
      temple: 'mayan_temple',
      calendar: 'game_ready_ancient_mayan_calendar',
      statue: 'mayan_statue_photogrammetry',
      ...Object.fromEntries(
        'piso pedestal pared plataforma pilar antorcha escaleras maceta cofre barril yunque martillo arma icono'
          .split(' ')
          .map((x) => [x, x]),
      ),
      joven: 'Guerrero Maya - Joven',
      colibri: 'Guerrero Maya - Colibrí',
      lagartija: 'Guerrero Maya - Lagartija Verde',
      violeta: 'Guerrero Maya - Edición Violeta',
      espadin: 'Guerrero Maya - Espadín y Tepeztate',
      pintada: 'pintada_a_mano',
      reposado: 'reposado',
    }
for (const [name, file] of Object.entries(entries)) {
  const input =
    hero ||
    resolve(
      source,
      files.find((x) => basename(x).normalize('NFC') === file + '.glb'),
    )
  const doc = await io.read(input)
  const root = doc.getRoot(),
    bounds = getBounds(root.listScenes()[0])
  const triangles = () =>
    root
      .listMeshes()
      .flatMap((m) => m.listPrimitives())
      .reduce((n, p) => n + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0)
  const count = triangles()
  const target = { temple: 20000, statue: 12000, kukulcan: 51000, cofre: 7000, maceta: 3500 }[name] || 4500
  if (count > target * 1.1)
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / count, error: 0.003 }))
  const size = ['temple', 'calendar', 'kukulcan'].includes(name) ? 1024 : 512
  await doc.transform(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, resize: [size, size], targetFormat: 'webp', quality: 84 }),
  )
  const dest = resolve(out, name + '.glb')
  await io.write(dest, doc)
  console.log(
    'RESULT',
    name,
    Math.round(statSync(dest).size / 1000),
    count,
    triangles(),
    bounds.max.map((v, i) => (v - bounds.min[i]).toFixed(3)).join(' '),
    root.listAnimations().map((a) => a.getName()),
  )
}
