import { surface } from '../game/scene/generation.ts'

// With `turn`, the box is rotated that much about its own middle.
export type Box = { minX: number; maxX: number; minZ: number; maxZ: number; turn?: number }
type Point = { x: number; z: number }

export const plaza = { x: 0, z: 4 }
// Visitors arrive by the southern road, pass under the gateway and step into the plaza.
export const spawn = { x: 0, z: 33, yaw: 0 }
export const gateway = { x: 0, z: 20 }
export const entrance = { x: 0, z: 54 }
// The city stands on a bluff over the sea, to the east, and a stone wall closes the other sides.
export const rampart = { west: -54, north: -62, south: 57 }
export const seaLevel = -11
// The white road that leaves the plaza to the east ends here, over the water.
export const lookout = { x: 45.5, z: 4 }
// The line of the low wall above the sea.
export const parapet = 48.45
// There a stone balcony reaches out past the cliff, so the beach can be seen straight below.
export const balcony = { minX: 47, maxX: 53.2, minZ: 0.4, maxZ: 7.6 }
// Kept free of jungle so that one can wander behind the buildings. No path is drawn there.
const clearings = [
  [{ x: -48, z: -56 }, { x: 42, z: -56 }],
  [{ x: -48, z: -56 }, { x: -48, z: 51 }],
  [{ x: -48, z: 51 }, { x: 42, z: 51 }],
  [{ x: 44, z: -54 }, { x: 44, z: 50 }],
] as const

// Where the ground breaks off, for each step along the coast. Towards the north a headland reaches out.
export function cliffEdge(z: number) {
  return 49.7 + 0.5 * Math.sin(z * 0.11) + 0.35 * Math.sin(z * 0.31) + 16 * Math.exp(-(((z + 36) / 7) ** 2))
}

// Meters beyond the cliff edge at which the sand meets the water.
export const shore = 20.4
// Two stelae welcome the visitor on both sides of the road, turned towards the gateway.
const welcome = Math.atan2(5.2, 6.4)
export const dateStela = { x: -5.2, z: 22.6, turn: welcome }

type Spot = {
  id: number
  slug: string
  label: string
  place: string
  // Where the building stands, how it is turned and the area kept free of jungle.
  site: Point & { turn: number; clear: number }
  // Where E works and where a direct visit lands, looking at the building.
  spot: Point & { radius: number }
  arrive: Point & { yaw: number }
}

// The plaza is a hexagon: the temple to the north, the gateway to the south and one zone on each
// of the other four sides, 60 degrees apart. Bearings are measured clockwise from the north.
function around(bearing: number, distance: number) {
  const angle = (bearing * Math.PI) / 180
  return { x: plaza.x + Math.sin(angle) * distance, z: plaza.z - Math.cos(angle) * distance }
}

// A building at the end of a road, facing the plaza.
function side(bearing: number, clear: number) {
  const turn = -(bearing * Math.PI) / 180
  return {
    site: { ...around(bearing, 32), turn, clear },
    spot: { ...around(bearing, 26), radius: 4.6 },
    arrive: { ...around(bearing, 19), yaw: turn },
  }
}

export const zones: readonly Spot[] = [
  // Beside the entrance road, where it does not stand in front of any sign of the plaza.
  { id: 1, slug: 'map', label: 'Map', place: 'Entrance stele',
    site: { x: 5.2, z: 22.6, turn: -welcome, clear: 0 }, spot: { x: 3.2, z: 22.6, radius: 2.4 },
    arrive: { x: -0.5, z: 22.6, yaw: -Math.PI / 2 } },
  { id: 2, slug: 'game', label: 'Game', place: 'Temple of Kukulkan',
    site: { x: 0, z: -44, turn: 0, clear: 19 }, spot: { x: 0, z: -21, radius: 8.6 }, arrive: { x: 0, z: -20, yaw: 0 } },
  { id: 3, slug: 'tokenomics', label: '$MZCAL Tokenomics', place: 'Market', ...side(60, 13) },
  { id: 4, slug: 'collections', label: 'Collections', place: 'Gallery palace', ...side(300, 14) },
  { id: 5, slug: 'mint', label: 'Mint', place: 'Artisan workshop', ...side(240, 11) },
  { id: 6, slug: 'mezcal', label: 'Mezcal', place: 'Maguey house', ...side(120, 11) },
]

export type Zone = Spot

// The plaza is laid out on one measure: fires at the corners of a regular hexagon round the
// shield, and in two lines, half that measure from the axis, from the entrance to the temple.
const ring = 12.5
const row = ring * Math.cos(Math.PI / 6)

export const braziers: readonly (readonly [number, number])[] = [
  ...[-ring / 2, ring / 2].flatMap((x) => [-3, -2, -1, 1, 2].map((k) => [x, plaza.z + k * row] as const)),
  [-ring, plaza.z],
  [ring, plaza.z],
  // Two more mark the lookout over the sea.
  [46.8, 0.4],
  [46.8, 7.6],
]

// The stela with each zone's name stands at the rim of the plaza, facing the shield, and always to
// the left of its road as seen from there, so that it is read before the way in. On one same side
// no two of them crowd each other.
export function signSpots() {
  return zones.filter((zone) => zone.site.clear).map(({ label, spot }) => {
    const length = Math.hypot(spot.x - plaza.x, spot.z - plaza.z)
    const dx = (spot.x - plaza.x) / length
    const dz = (spot.z - plaza.z) / length
    return { label, x: plaza.x + dx * 9.8 + dz * 3.8, z: plaza.z + dz * 9.8 - dx * 3.8, turn: Math.atan2(dx, dz) + Math.PI }
  })
}

const land = surface(7)
const base = land.height(0, 0)
const radius = 0.4

function toSegment(x: number, z: number, from: Point, to: Point) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const t = Math.max(0, Math.min(1, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - from.x - dx * t, z - from.z - dz * t)
}

const toPath = (x: number, z: number, end: Point) => toSegment(x, z, plaza, end)

function smooth(t: number) {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

// Where each road ends: past the spot where E works, up to the front of the building. The temple's
// E spot starts well before its stairs, so its road is given its own end.
export const roads: readonly Point[] = [
  ...zones.filter((zone) => zone.site.clear).map(({ slug, spot }) => slug === 'game'
    ? { x: 0, z: -29.2 }
    : { x: plaza.x + (spot.x - plaza.x) * 1.1, z: plaza.z + (spot.z - plaza.z) * 1.1 }),
  entrance,
]

// White stone underfoot: the round plaza and the roads that leave it. Elsewhere it is earth.
export function paved(x: number, z: number) {
  return Math.hypot(x - plaza.x, z - plaza.z) < 10 || roads.some((end) => toPath(x, z, end) < 2.05)
}

// Distance outside the cleared ground (plaza, causeways and buildings). Zero or less is inside.
export function wild(x: number, z: number) {
  let distance = Math.min(Math.hypot(x, z - 2) - 46, toPath(x, z, entrance) - 5.5)
  for (const [from, to] of clearings) distance = Math.min(distance, toSegment(x, z, from, to) - 1.8)
  for (const { site, spot } of zones) {
    distance = Math.min(distance, toPath(x, z, spot) - 5.5)
    if (site.clear) distance = Math.min(distance, Math.hypot(x - site.x, z - site.z) - site.clear)
  }
  return distance
}

// Flat inside the walls, rolling hills beyond them, and to the east a drop to the beach.
export function terrain(x: number, z: number) {
  const outside = Math.hypot(
    Math.max(0, rampart.west - 2 - x),
    Math.max(0, rampart.north - 2 - z, z - rampart.south - 2),
  )
  const over = x - cliffEdge(z)
  const hills = (land.height(x, z) - base) * smooth(wild(x, z) / 12) * smooth(outside / 10) * smooth(-over / 16)
  if (over <= 0) return hills
  // A flat strip of sand under the cliff, then a gentle slope into the water.
  const beach = -9.6 - Math.max(0, over - 14) * 0.22
  return hills + (beach - hills) * smooth(over / 5)
}

// Where feet and buildings rest: the terrain, or the balcony that hangs over it.
export function height(x: number, z: number) {
  const onBalcony = x > balcony.minX && x < balcony.maxX && z > balcony.minZ && z < balcony.maxZ
  return onBalcony ? 0 : terrain(x, z)
}

export function walkable(x: number, z: number, obstacles: readonly Box[]) {
  // The inner faces of the walls and the parapet above the sea, which steps out at the balcony.
  const out = x < balcony.maxX - 0.8 && z > balcony.minZ + 0.6 && z < balcony.maxZ - 0.6
  if (x < rampart.west + 1.4 || x > 47.5 && !out || z < rampart.north + 1.4 || z > rampart.south - 1.4) return false
  return obstacles.every((box) => {
    // A turned box is met in its own coordinates, so it does not block the air round its corners.
    let px = x
    let pz = z
    if (box.turn) {
      const middleX = (box.minX + box.maxX) / 2
      const middleZ = (box.minZ + box.maxZ) / 2
      const sin = Math.sin(box.turn)
      const cos = Math.cos(box.turn)
      px = middleX + (x - middleX) * cos - (z - middleZ) * sin
      pz = middleZ + (x - middleX) * sin + (z - middleZ) * cos
    }
    const dx = px - Math.max(box.minX, Math.min(box.maxX, px))
    const dz = pz - Math.max(box.minZ, Math.min(box.maxZ, pz))
    return dx * dx + dz * dz >= radius * radius
  })
}

// The model of each zone and the parts of it that stop the visitor, in the building's own coordinates.
export const buildings: Record<string, { name: string; solid: (readonly [number, number, number, number])[] }> = {
  map: { name: 'estela', solid: [[0, 0, 2.6, 1.5]] },
  game: { name: 'piramide', solid: [[0, 0, 22, 22], [0, 12.6, 6.4, 3.8]] },
  tokenomics: { name: 'mercado', solid: [[-4.6, 0, 3.6, 2.8], [0, 0, 3.6, 2.8], [4.6, 0, 3.6, 2.8], [0, 3, 1.2, 1.7]] },
  collections: { name: 'palacio', solid: [[0, 0, 17, 6.6]] },
  mint: {
    name: 'taller',
    solid: [[-3.7, -2.7, 0.4, 0.4], [3.7, -2.7, 0.4, 0.4], [-3.7, 2.7, 0.4, 0.4], [3.7, 2.7, 0.4, 0.4],
      [0, 0.6, 2.4, 1.1], [-2.4, -1.3, 2.3, 2.3], [2.2, -2.3, 2.7, 0.7]],
  },
  mezcal: { name: 'casa_maguey', solid: [[0, -0.2, 7.4, 5.4], [5.6, 0.8, 3.2, 3.2]] },
}

export function nearby(x: number, z: number) {
  return zones.find(({ spot }) => Math.hypot(x - spot.x, z - spot.z) < spot.radius)?.id ?? 0
}

// World footprint of a box given in a building's own coordinates.
export function footprint(
  site: Point & { turn: number },
  [x, z, width, depth]: readonly [number, number, number, number],
): Box {
  const sin = Math.sin(site.turn)
  const cos = Math.cos(site.turn)
  const cx = site.x + x * cos + z * sin
  const cz = site.z - x * sin + z * cos
  return { minX: cx - width / 2, maxX: cx + width / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2, turn: site.turn }
}
