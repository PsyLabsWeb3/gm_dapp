// The city is green: tufts of grass over every open lawn and palms among the outer buildings.
import * as T from 'three'
import { touches, type Solid } from './clearance'
import { palm, random, scatterSectors } from './coast'
import { paved, plaza, walkable, wild, type Box } from './world'

type Maps = (surface: 'bark' | 'leaf') => T.MeshStandardMaterialParameters

// A handful of blades that lean apart.
function tuft() {
  const points: number[] = []
  for (let k = 0; k < 6; k++) {
    const angle = k * 2.4
    const x = Math.cos(angle)
    const z = Math.sin(angle)
    const height = 0.17 + (k % 3) * 0.05
    points.push(x * 0.05 - z * 0.022, 0, z * 0.05 + x * 0.022, x * 0.05 + z * 0.022, 0, z * 0.05 - x * 0.022, x * 0.14, height, z * 0.14)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  // Lit like the ground they grow from, whichever way a blade faces.
  geometry.setAttribute('normal', new T.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  return geometry
}

// A palm leans and spreads: check its trunk and the whole ring of fronds, not just where it stands.
function crowded(matrix: T.Matrix4, solids: readonly Solid[]) {
  const size = matrix.getMaxScaleOnAxis()
  const at = (x: number, y: number, z: number, radius: number) => {
    const point = new T.Vector3(x, y, z).applyMatrix4(matrix)
    return touches(solids, point.x, point.y, point.z, radius * size)
  }
  const trunk = [[0.1, 1], [0.3, 2.2], [0.95, 4.4], [1.6, 5.6]].some(([x, y]) => at(x, y, 0, 0.5))
  return trunk || Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4)
    .some((angle) => at(1.9 + Math.cos(angle) * 2.4, 6, Math.sin(angle) * 2.4, 1.1))
}

// `obstacles` holds what is already built; the palms add their trunks to it.
// `solids` are the buildings and walls that no leaf may run through.
export function lawn(scene: T.Scene, maps: Maps, obstacles: Box[], solids: readonly Solid[], mobile: boolean) {
  const rand = random(523)
  const object = new T.Object3D()
  const place = (x: number, z: number, size: number) => {
    object.position.set(x, -0.05, z)
    object.rotation.set(0, rand() * 6, 0)
    object.scale.setScalar(size)
    object.updateMatrix()
    return object.matrix.clone()
  }

  const palms: T.Matrix4[] = []
  const trunks: Box[] = []
  for (let i = 0; i < 900 && palms.length < 34; i++) {
    const x = -50 + rand() * 94
    const z = -57 + rand() * 109
    // Only far from the plaza, off the roads and clear of the view over the sea.
    if (Math.hypot(x - plaza.x, z - plaza.z) < 35 || wild(x, z) > 0 || x > 34 && Math.abs(z - 4) < 15) continue
    const free = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([dx, dz]) =>
      walkable(x + dx, z + dz, obstacles) && !paved(x + dx, z + dz))
    if (!free || trunks.some((trunk) => Math.hypot(trunk.minX + 0.25 - x, trunk.minZ + 0.25 - z) < 6)) continue
    const matrix = place(x, z, 0.75 + rand() * 0.45)
    if (crowded(matrix, solids)) continue
    palms.push(matrix)
    trunks.push({ minX: x - 0.25, maxX: x + 0.25, minZ: z - 0.25, maxZ: z + 0.25 })
  }
  obstacles.push(...trunks)
  const shapes = palm()
  const distant = mobile ? palm(true) : undefined
  scatterSectors(scene, shapes.trunk, new T.MeshStandardMaterial({ ...maps('bark'), color: 0xc9a478 }), palms, distant ? { distance: 22, distantGeometry: distant.trunk } : {})
  scatterSectors(scene, shapes.crown, new T.MeshStandardMaterial({ ...maps('leaf'), color: 0x74b85c, side: T.DoubleSide, flatShading: true }), palms, distant ? { distance: 22, distantGeometry: distant.crown } : {})
  scatterSectors(scene, shapes.nuts, new T.MeshStandardMaterial({ color: 0x6b5526, roughness: 0.9 }), palms, distant ? { distance: 22, distantGeometry: distant.nuts } : {})

  const tufts: T.Matrix4[] = []
  for (let i = 0; i < 16000 && tufts.length < 9000; i++) {
    const x = -52 + rand() * 100
    const z = -60 + rand() * 115
    if (paved(x, z) || paved(x + 0.4, z) || paved(x - 0.4, z) || touches(solids, x, 0.1, z, 0.2) || !walkable(x, z, obstacles)) continue
    tufts.push(place(x, z, 0.7 + rand() * 0.8))
  }
  const blades = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1 })
  // Subsample after placement so the seeded layout and palm collisions stay stable.
  const visibleTufts = mobile ? tufts.filter((_, index) => index % 2 === 0) : tufts
  scatterSectors(scene, tuft(), blades, visibleTufts, {
    tints: [0x5f9a3a, 0x77ad45, 0x4c8a40, 0x8ab552],
    distance: mobile ? 28 : 60,
  })
}
