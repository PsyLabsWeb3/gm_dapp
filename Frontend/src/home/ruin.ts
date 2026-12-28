// Weathered limestone ashlar, painted on a canvas: uneven blocks, deep joints, lichen and moss.
import * as T from 'three'

const size = 512

function hash(x: number, y: number, seed: number) {
  const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return v - Math.floor(v)
}

// Value noise that repeats with the texture; `cells` is the number of bumps across it.
function noise(x: number, y: number, cells: number, seed: number) {
  const u = (x / size) * cells
  const v = (y / size) * cells
  const i = Math.floor(u)
  const j = Math.floor(v)
  const s = (u - i) ** 2 * (3 - 2 * (u - i))
  const t = (v - j) ** 2 * (3 - 2 * (v - j))
  const at = (a: number, b: number) => hash((a + cells) % cells, (b + cells) % cells, seed)
  return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t
}

// Cuts `size` pixels into uneven lengths and returns where each one starts.
function cuts(low: number, high: number, seed: number) {
  const starts = [0]
  for (let k = 0, at = 0; ; k++) {
    at += low + hash(k, seed, 3) * (high - low)
    if (at > size - low) return starts
    starts.push(at)
  }
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Cool greys on purpose: the low red sun warms them.
const stones = [[174, 178, 166], [144, 150, 142], [194, 196, 182], [160, 158, 140]]

export function ruin(): T.MeshStandardMaterialParameters {
  const rows = cuts(52, 100, 1)
  const courses = rows.map((_, k) => ({ shift: hash(k, 9, 5) * size, blocks: cuts(64, 190, 11 + k) }))
  const heights = new Float32Array(size * size)
  const color = new ImageData(size, size)
  const wrap = (v: number) => ((v % size) + size) % size

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Warped coordinates make every joint crooked.
      const px = wrap(x + (noise(x, y, 24, 1) - 0.5) * 14 + (noise(x, y, 80, 2) - 0.5) * 5)
      const py = wrap(y + (noise(x, y, 24, 3) - 0.5) * 12 + (noise(x, y, 80, 4) - 0.5) * 5)
      let row = rows.length - 1
      while (rows[row] > py) row--
      const { shift, blocks } = courses[row]
      const along = wrap(px + shift)
      let block = blocks.length - 1
      while (blocks[block] > along) block--
      const edge = Math.min(along - blocks[block], (blocks[block + 1] ?? size) - along, py - rows[row], (rows[row + 1] ?? size) - py)

      const grain = noise(x, y, 128, 5)
      const pit = smooth(0.7, 0.82, noise(x, y, 96, 6))
      const lump = noise(x, y, 20, 7)
      const stone = smooth(1.5, 14, edge)
      heights[y * size + x] = stone * (0.55 + 0.3 * hash(block, row, 8) + 0.35 * lump) + grain * 0.12 - pit * 0.25

      const base = stones[Math.floor(hash(block, row, 9) * stones.length)]
      const shade = 0.8 + 0.28 * grain + 0.16 * (lump - 0.5) - 0.3 * pit
      // Black lichen in large patches and moss creeping out of the joints.
      const lichen = smooth(0.56, 0.78, noise(x, y, 5, 10) * 0.65 + noise(x, y, 22, 11) * 0.35)
      const moss = smooth(0.55, 0.72, noise(x, y, 7, 12) * 0.7 + noise(x, y, 40, 13) * 0.3) * (1 - 0.6 * smooth(2, 22, edge))
      const joint = 1 - smooth(0.5, 5, edge)
      for (let c = 0; c < 3; c++) {
        let v = base[c] * shade
        v += ([66, 66, 58][c] - v) * lichen * 0.7
        v += ([86, 102, 52][c] * (0.7 + 0.6 * grain) - v) * moss
        v += ([48, 44, 32][c] - v) * joint * 0.9
        color.data[(y * size + x) * 4 + c] = v
      }
      color.data[(y * size + x) * 4 + 3] = 255
    }
  }

  const normal = new ImageData(size, size)
  const height = (x: number, y: number) => heights[wrap(y) * size + wrap(x)]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (height(x - 1, y) - height(x + 1, y)) * 3.2
      const ny = (height(x, y + 1) - height(x, y - 1)) * 3.2
      const length = Math.hypot(nx, ny, 1)
      normal.data.set([(nx / length) * 127 + 128, (ny / length) * 127 + 128, (1 / length) * 127 + 128, 255], (y * size + x) * 4)
    }
  }

  const texture = (pixels: ImageData) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    canvas.getContext('2d')!.putImageData(pixels, 0, 0)
    const map = new T.CanvasTexture(canvas)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
    return map
  }
  const map = texture(color)
  map.colorSpace = T.SRGBColorSpace
  return { map, normalMap: texture(normal), roughness: 1 }
}
