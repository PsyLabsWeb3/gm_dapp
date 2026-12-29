import type { Journal } from '../progress/quests'
import { questItems } from './questItems'
import { riverside } from './river'
import { createPortal } from './portal'
import { gate } from '../farm/navigation'
import * as T from 'three'
import { type Ledger, type Location } from '../progress/journey'
import {
  reverseTemple,
  randomAt,
  size,
  step,
  trail,
  site,
  sector,
  sectorKey,
  surface,
  settlement,
  channel,
  passable,
} from './generation'
import { plantNursery } from './grove'

export function createJungle(assets: Map<string, T.Group>, seed: number, mobile: boolean) {
  const scene = new T.Scene()
  const errands = questItems(scene, seed)
  const entry = createPortal()
  entry.group.scale.setScalar(0.69)
  entry.group.visible = true
  scene.add(entry.group)
  const fog = new T.Fog(0xb2cf9b, 9, mobile ? 32 : 45)
  scene.fog = fog
  scene.background = fog.color
  const shore = riverside()
  const nursery = plantNursery(),
    land = surface(seed)
  const grass = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })
  const rings = new T.TorusGeometry(0.94, 0.023, 6, 48)
  const gem = new T.OctahedronGeometry(0.21)
  const colors = { 10: 0x69ffac, 25: 0x62cbff, 50: 0xda8aff }
  const lights = new Map(
    Object.values(colors).map((c) => [c, new T.MeshBasicMaterial({ color: c, toneMapped: false })]),
  )
  const templates = new Map<string, T.Group>()
  const motes = new T.BufferGeometry()
  const dust = new Float32Array(900)
  for (let i = 0; i < dust.length; i += 3)
    dust.set([Math.random() * 36 - 18, Math.random() * 6 - 1, Math.random() * 36 - 18], i)
  motes.setAttribute('position', new T.BufferAttribute(dust, 3))
  const flies = new T.Points(
    motes,
    new T.PointsMaterial({
      color: 0xffef75,
      size: 0.048,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  scene.add(flies)

  // Normalize the source model once, then share the geometry across all sectors.
  function template(key: string) {
    let root = templates.get(key)
    if (!root) {
      root = new T.Group()
      const model = assets.get(key)!.clone()
      if (key === 'statue') {
        model.rotateOnWorldAxis(new T.Vector3(0, 0, 1), -0.74)
        model.rotateOnWorldAxis(new T.Vector3(1, 0, 0), 0.19)
      }
      const bounds = new T.Box3().setFromObject(model, true)
      const center = bounds.getCenter(new T.Vector3()),
        dimensions = bounds.getSize(new T.Vector3())
      model.position.sub(new T.Vector3(center.x, bounds.min.y, center.z))
      root.add(model)
      root.scale.set(1 / dimensions.x, 1 / dimensions.y, 1 / dimensions.z)
      templates.set(key, root)
    }
    return root.clone()
  }

  function build(i: number, j: number) {
    const group = new T.Group(),
      boxes: T.Box3[] = []
    const wx = i * size,
      wz = j * size
    const height = (x: number, z: number) => land.height(x + wx, z + wz)
    function block(x: number, y: number, z: number, w: number, d: number, h: number) {
      boxes.push(
        new T.Box3(new T.Vector3(x - w / 2, y, z - d / 2), new T.Vector3(x + w / 2, y + h, z + d / 2)),
      )
    }
    const landmark = site(seed, i, j)
    const village = settlement(seed, i, j)
    const rand = randomAt(seed + 18, i, j)
    const verts: number[] = [],
      tints: number[] = [],
      indices: number[] = []
    const n = size / step
    const green = new T.Color(0x57762e),
      mud = new T.Color(0xb7a57c),
      sand = new T.Color(0xbd9657),
      tint = new T.Color()
    for (let b = 0; b <= n; b++)
      for (let a = 0; a <= n; a++) {
        const x = a * step - size / 2,
          z = b * step - size / 2
        const X = x + wx,
          Z = z + wz
        verts.push(x, land.vertex(X, Z), z)
        let path = trail(X, Z)
        if (landmark) path = Math.min(path, Math.hypot(x - landmark.x, z - landmark.z) - 2.3)
        if (!i && !j && z > -5 && z < 9) path = Math.min(path, Math.abs(x))
        if (village)
          path = Math.min(path, Math.max(Math.abs(x * village.side - 9.4) - 3.4, Math.abs(z) - 5.7))
        const noise = 0.82 + 0.12 * Math.cos(X * 0.8 + Z * 0.27) + 0.14 * Math.sin(Z * 0.53 - X * 0.75)
        tint
          .copy(green)
          .lerp(sand, T.MathUtils.smoothstep(2.28 - path, 0, 1.51))
          .lerp(mud, T.MathUtils.smoothstep(5.6 - channel(X, Z), 0, 1.52))
          .multiplyScalar(noise)
        tints.push(tint.r, tint.g, tint.b)
        if (b < n && a < n) {
          const k = a + b * (n + 1)
          indices.push(k, k + n + 1, k + n + 2, k, k + n + 2, k + 1)
        }
      }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const ground = new T.Mesh(geo, grass)
    ground.receiveShadow = true
    group.add(ground)
    const plants = nursery.grow(group, seed, i, j, landmark, height, block)
    const features = shore.build(group, seed, i, j, height, block)
    let treasure
    if (landmark) {
      const { x, z, xp, id } = landmark
      const y = height(x, z)
      // Face the river when a rare temple would close the bridge approach.
      const reverse = xp === 50 && reverseTemple(j, z)
      function place(
        key: string,
        dx: number,
        dz: number,
        w: number,
        h: number,
        d: number,
        angle = 0,
        solid = true,
      ) {
        if (reverse) {
          dx = -dx
          dz = -dz
          angle += Math.PI
        }
        const root = template(key)
        root.scale.multiply(new T.Vector3(w, h, d))
        root.position.set(x + dx, y - 0.055, z + dz)
        root.rotation.y = angle
        group.add(root)
        if (solid) block(x + dx, y - 0.35, z + dz, w * 0.94, d * 0.94, h + 0.35)
        return root
      }
      if (xp === 50) place('temple', 0, -4.9, 13, 7.7, 6.1)
      if (xp === 25) place('statue', 0, -2.65, 3.1, 4.9, 2.1, Math.PI * 0.7)
      for (const side of [-1, 1]) {
        const dx = side * 2.8
        place('pilar', dx, -2.1, 1.2, xp === 10 ? 2 + rand() * 2.5 : 4.8, 1.25)
        place('pilar', dx, 2.3, 1.1, xp === 10 ? 1 + rand() * 2 : 3.75, 1.1)
        place('maceta', side * 3.85, 2.9, 1.06, 1.14, 1.06, side)
        if (xp !== 50) place('pared', side * 2.3, -3.4, 3.3, 1 + rand() * 0.74, 0.48)
      }
      if (xp === 10) place('pedestal', 0, -2.85, 1.5, 1.36, 1.2)
      for (let k = 0; k < 4; k++) {
        const slab = place('piso', 0, k + 1, 3.5, 0.07, 1, 0, false)
        slab.position.y = y - 0.05
      }
      const chest = place('cofre', 0, 0, 1.61, 1.48, 1.1)
      const lid = chest.getObjectByName('lidHinge')!
      lid.rotation.x = 1.81
      const material = lights.get(colors[xp])!
      const ring = new T.Mesh(rings, material)
      ring.rotation.x = -Math.PI / 2
      ring.position.set(x, y + 0.075, z)
      const beacon = new T.Mesh(gem, material)
      beacon.position.set(x, y + 2, z)
      beacon.scale.y = 1.68
      group.add(ring, beacon)
      treasure = { id, xp, lid, ring, beacon, y, point: new T.Vector3(x, y, z) }
    }
    scene.add(group)
    return {
      group,
      i,
      j,
      boxes,
      features,
      treasure,
      dispose() {
        group.removeFromParent()
        geo.dispose()
        features.dispose()
        plants.forEach((mesh) => mesh.dispose())
      },
    }
  }

  type Chunk = ReturnType<typeof build>
  const chunks = new Map<string, Chunk>()
  const obstacles: T.Box3[] = []
  let ox = 0,
    oz = 0
  let queue: [number, number][] = []
  function mount(i: number, j: number) {
    const chunk = build(i, j)
    chunks.set(sectorKey(i, j), chunk)
    chunk.group.position.set(i * size - ox, 0, j * size - oz)
  }
  function center(i: number, j: number) {
    ox = i * size
    oz = j * size
    queue = []
    obstacles.length = 0
    for (const [id, c] of chunks) {
      if (Math.max(Math.abs(c.i - i), Math.abs(c.j - j)) > 2) {
        c.dispose()
        chunks.delete(id)
      }
    }
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++) {
        const x = i + dx,
          z = j + dz,
          key = sectorKey(x, z)
        const near = Math.max(Math.abs(dx), Math.abs(dz)) <= 1
        if (!chunks.has(key)) {
          if (!near) {
            queue.push([x, z])
            continue
          }
          mount(x, z)
        }
        const c = chunks.get(key)!
        c.group.position.set(dx * size, 0, dz * size)
        if (near) for (const box of c.boxes) obstacles.push(box.clone().translate(c.group.position))
      }
  }
  function prepare(p: Location) {
    center(sector(p.x), sector(p.z))
    return { x: p.x - ox, z: p.z - oz }
  }
  function animate(t: number, p: T.Vector3, items: Ledger, dt: number, book?: Journal) {
    const dx = sector(p.x),
      dz = sector(p.z)
    if (dx || dz) {
      center(ox / size + dx, oz / size + dz)
      p.x -= dx * size
      p.z -= dz * size
    }
    // Spread the outer, fog-covered ring across frames.
    const next = queue.shift()
    if (next) mount(...next)
    entry.group.position.set(gate.x - ox, land.height(gate.x, gate.z) + 1.28, gate.z - oz)
    entry.group.visible = Math.abs(ox) < 50 && Math.abs(oz) < 50
    if (entry.group.visible) entry.animate(t)
    flies.position.copy(p)
    flies.rotation.y = t * 0.018
    flies.position.y += 0.32 * Math.sin(t)
    shore.clock.value = t
    let speaker
    let closest
    for (const c of chunks.values()) {
      // Never submit an entire grove hidden behind the fog, including shadow passes.
      const distanceX = Math.max(0, Math.abs(c.group.position.x - p.x) - size / 2)
      const distanceZ = Math.max(0, Math.abs(c.group.position.z - p.z) - size / 2)
      c.group.visible = distanceX * distanceX + distanceZ * distanceZ < (fog.far + 12) ** 2
      if (c.group.visible) {
        const local = c.features.update(t, dt, p.x - c.group.position.x, p.z - c.group.position.z)
        if (local) speaker = local
      }
      const s = c.treasure
      if (!s) continue
      const opened = !!items[s.id]
      s.ring.visible = s.beacon.visible = !opened
      s.lid.rotation.x = T.MathUtils.damp(s.lid.rotation.x, opened ? 0 : 1.81, 8, dt)
      s.beacon.position.y = s.y + 1.97 + 0.12 * Math.sin(3 * t)
      s.beacon.rotation.y = t * 1.7
      if (!opened && p.distanceTo(s.point) < 2.32 && c.i === ox / size && c.j === oz / size) closest = s
    }
    const pickup = errands.update(book, t, ox, oz, p, land.height)
    return { treasure: closest, speaker, pickup }
  }
  return {
    scene,
    far: fog.far + 1,
    obstacles,
    animate,
    prepare,
    location: (p: T.Vector3, yaw: number) => ({ x: p.x + ox, z: p.z + oz, yaw }),
    height: (x: number, z: number) => land.floor(x + ox, z + oz),
    passable: (x: number, z: number) => passable(x + ox, z + oz),
    dispose() {
      for (const c of chunks.values()) c.dispose()
      chunks.clear()
      entry.group.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Points) {
          o.geometry.dispose()
          o.material.dispose()
          if (o instanceof T.InstancedMesh) o.dispose()
        }
      })
      errands.dispose()
      shore.dispose()
      nursery.dispose()
      grass.dispose()
      gem.dispose()
      rings.dispose()
      lights.forEach((m) => m.dispose())
      motes.dispose()
      flies.material.dispose()
    },
  }
}
