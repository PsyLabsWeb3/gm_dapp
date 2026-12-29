import * as T from 'three'
import { randomAt, size, trail, settlement, cliff, channel, type site } from './generation'

// Folded, tapering fronds. The central rib arches up and the tip drops below it.
function frond() {
  const points: number[] = [],
    faces: number[] = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6,
      w = 0.26 * Math.sin(Math.PI * t) ** 0.7
    const y = 0.27 * Math.sin(t * Math.PI) - 0.16 * t
    points.push(-w, y - w * 0.26, t, 0, y, t, w, y - w * 0.26, t)
    if (i > 0) for (let k = i * 3 - 3; k < i * 3 - 1; k++) faces.push(k, k + 3, k + 1, k + 1, k + 3, k + 4)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

export function plantNursery() {
  const wood = new T.CylinderGeometry(0.18, 0.36, 1, 8)
  const crown = new T.DodecahedronGeometry(1, 0)
  const leaf = frond()
  const stone = new T.IcosahedronGeometry(1, 0)
  const flower = new T.OctahedronGeometry(1)
  const matte = new T.MeshStandardMaterial({ flatShading: true })
  const green = new T.MeshStandardMaterial({ flatShading: true, side: T.DoubleSide })
  const bloom = new T.MeshBasicMaterial()
  const obj = new T.Object3D(),
    color = new T.Color()

  function grow(
    group: T.Group,
    seed: number,
    i: number,
    j: number,
    landmark: ReturnType<typeof site>,
    height: (x: number, z: number) => number,
    block: (x: number, y: number, z: number, w: number, d: number, h: number) => void,
  ) {
    const rand = randomAt(seed + 3127, i, j)
    const village = settlement(seed, i, j),
      ridge = cliff(seed, i, j)
    const trunks = new T.InstancedMesh(wood, matte, 60)
    const canopy = new T.InstancedMesh(crown, matte, 180)
    const fronds = new T.InstancedMesh(leaf, green, 1480)
    const rocks = new T.InstancedMesh(stone, matte, 100)
    const petals = new T.InstancedMesh(flower, bloom, 438)
    const batches = [trunks, canopy, fronds, rocks, petals]
    for (const mesh of batches) {
      mesh.count = 0
      mesh.receiveShadow = true
      mesh.castShadow = mesh === trunks || mesh === canopy
      group.add(mesh)
    }
    function put(
      mesh: T.InstancedMesh,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      tint: number,
      angle = 0,
      tilt = 0,
    ) {
      obj.position.set(x, y, z)
      obj.rotation.set(tilt, angle, 0, 'YXZ')
      obj.scale.set(sx, sy, sz)
      obj.updateMatrix()
      mesh.setMatrixAt(mesh.count, obj.matrix)
      mesh.setColorAt(mesh.count++, color.setHex(tint).multiplyScalar(0.72 + rand() * 0.47))
    }
    for (let k = 0; k < 268; k++) {
      const x = (rand() - 0.5) * size,
        z = (rand() - 0.5) * size
      const path = trail(x + i * size, z + j * size)
      const dx = landmark ? Math.abs(x - landmark.x) : 99,
        dz = landmark ? Math.abs(z - landmark.z) : 99
      if (landmark && dx < (landmark.xp === 50 ? 8 : 4.8) && dz < (landmark.xp === 50 ? 8 : 5)) continue
      if (!i && !j && Math.abs(x) < 2.7 && z > -8 && z < 13) continue
      if (!i && !j && Math.hypot(x - 2.35, z - 3.8) < 2.15) continue
      if (village && x * village.side > 4.6 && x * village.side < 15 && Math.abs(z) < 11.7) continue
      if (ridge && x * ridge.side > 6.7 && z * ridge.end > 4.25 && z * ridge.end < 12.2) continue
      if (channel(x + i * size, z + j * size) < (k < 60 ? 6.25 : 4.6)) continue
      const y = height(x, z)
      if (k < 60) {
        if (path < 2.65) continue
        const h = 4.6 + rand() * 7,
          s = 0.7 + rand() * 0.72
        put(trunks, x, y + h * 0.5 - 0.22, z, s, h + 0.5, s, 0x523c29)
        block(x, y - 0.45, z, s * 0.48, s * 0.48, h)
        if (rand() < 0.48) {
          for (let l = 0; l < 10; l++) {
            const r = 2.4 + rand() * 1.95
            put(
              fronds,
              x,
              y + h,
              z,
              r * 0.67,
              r,
              r,
              l % 2 ? 0x388039 : 0x619237,
              l * 2.4,
              rand() * 0.64 - 0.31,
            )
          }
        } else {
          for (let l = 0; l < 3; l++) {
            const r = 1.55 + rand() * 1.9
            put(
              canopy,
              x + Math.cos(l * 2.1),
              y + h + l * 0.64,
              z + Math.sin(l * 2.1),
              r,
              r * 0.62,
              r,
              [0x164b37, 0x326939, 0x629136][l],
              rand() * 6,
            )
          }
        }
      } else if (k < 206) {
        if (path < 1.45) continue
        const r = 0.42 + rand() ** 2 * 1.35
        for (let l = 0; l < 6; l++) {
          put(
            fronds,
            x,
            y - 0.07,
            z,
            r * 0.72,
            r,
            r,
            [0x28763e, 0x619b37, 0x156445, 0x91af43][l % 4],
            l * 2.4 + x,
            -0.28 - rand() * 0.94,
          )
        }
        if (rand() < 0.18)
          for (let l = 0; l < 3; l++) {
            put(
              petals,
              x + 0.13 * Math.cos(l * 2.1),
              y + 0.55 * r + rand() * 0.27,
              z + 0.13 * Math.sin(l * 2.1),
              0.09,
              0.24,
              0.09,
              l === 0 ? 0xffcc43 : 0xff5625,
              l * 2.1,
              0.42,
            )
          }
      } else {
        const r = path < 1.4 ? 0.05 + rand() * 0.17 : 0.15 + rand() * 0.67
        put(rocks, x, y - 0.03, z, r, r * 0.53, r * 0.84, path < 1.4 ? 0xc19960 : 0x667040, rand() * 6)
      }
    }
    return batches
  }
  return {
    grow,
    dispose() {
      for (const item of [wood, crown, leaf, stone, flower, matte, green, bloom]) item.dispose()
    },
  }
}
