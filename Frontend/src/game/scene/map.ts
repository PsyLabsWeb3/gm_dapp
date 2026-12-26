import { createPortal } from './portal'
import { paving } from './paving'
import { floor, stairs } from './terrain'
import * as T from 'three'
import { type Bottle, type Progress, type Target, type Torch, unlocked } from '../progress'

export const essential = [
  'kukulcan',
  'temple',
  'piso',
  'pilar',
  'calendar',
  'statue',
  'cofre',
  'antorcha',
  'pedestal',
  'maceta',
  'escaleras',
  'plataforma',
  'pared',
  'barril',
  'yunque',
  'arma',
  'martillo',
  'icono',
]

const hiding: Record<Bottle, [number, number]> = {
  joven: [2.8, 4.7],
  colibri: [-10.9, 3.2],
  lagartija: [10.7, -3.6],
  reposado: [9.6, 9.6],
  pintada: [-9.4, 9.5],
  espadin: [1.7, -3.25],
  violeta: [-5.7, -9.6],
}
// The supplied chest is open and both parts share a mesh. Isolate the
// disconnected panels extending above the gold coins to rotate the entire lid.
function hingeLid(chest: T.Group) {
  const box = chest.getObjectByName('Cofre') as T.Mesh
  const geometry = box.geometry
  const positions = geometry.getAttribute('position')
  const index = geometry.getIndex()!
  const parent = Array.from({ length: positions.count }, (_, i) => i)
  const joints = new Map<string, number>()
  function component(i: number): number {
    while (parent[i] !== i) i = parent[i]
    return i
  }
  for (let i = 0; i < positions.count; i++) {
    const key = [positions.getX(i), positions.getY(i), positions.getZ(i)].map((n) => n.toFixed(4)).join(',')
    parent[i] = joints.get(key) ?? i
    joints.set(key, i)
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    parent[component(a)] = component(b)
    parent[component(b)] = component(c)
  }
  const panels = new Set<number>()
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) > 2.06) panels.add(component(i))
  }
  const lid: number[] = [],
    base: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const target = panels.has(component(index.getX(i))) ? lid : base
    target.push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  }
  const cover = new T.Mesh(geometry.clone(), box.material)
  cover.geometry.setIndex(lid)
  geometry.setIndex(base)
  const joint = new T.Group()
  joint.name = 'lidHinge'
  joint.position.set(0, 1.86, -1.12)
  cover.position.copy(joint.position).negate()
  cover.castShadow = true
  joint.add(cover)
  box.add(joint)
  return joint
}

export function buildMap(
  scene: T.Scene,
  assets: Map<string, T.Group>,
  load: (key: string) => Promise<T.Group>,
  warn: () => void,
) {
  paving(scene)
  const obstacles: T.Box3[] = []
  const points = new Map<Target, T.Vector3>()
  const fires = new Map<Torch, T.Group>()
  const items = new Map<Bottle, T.Group>()
  const requested = new Set<Bottle>()
  const retry = new Map<Bottle, number>()
  function place(
    key: string,
    x: number,
    z: number,
    height: number,
    y = floor(x, z),
    angle = 0,
    width?: number,
    depth?: number,
  ) {
    const root = new T.Group(),
      model = assets.get(key)!.clone()
    if (key === 'statue') {
      model.rotateOnWorldAxis(new T.Vector3(0, 0, 1), -0.74)
      model.rotateOnWorldAxis(new T.Vector3(1, 0, 0), 0.19)
    }
    const box = new T.Box3().setFromObject(model, true)
    const center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3())
    model.position.sub(new T.Vector3(center.x, box.min.y, center.z))
    root.add(model)
    root.position.set(x, y, z)
    root.scale.set(
      width ? width / size.x : height / size.y,
      height / size.y,
      depth ? depth / size.z : height / size.y,
    )
    root.rotation.y = angle
    scene.add(root)
    return root
  }
  function block(x: number, z: number, w: number, d: number, h: number, y = floor(x, z)) {
    obstacles.push(
      new T.Box3(new T.Vector3(x - w / 2, y, z - d / 2), new T.Vector3(x + w / 2, y + h, z + d / 2)),
    )
  }
  function column(x: number, z: number, h: number) {
    place('pilar', x, z, h, undefined, 0, 1.36, 1.34)
    block(x, z, 1.25, 1.25, h)
  }
  for (const x of [-9, -3, 3, 9]) {
    for (const z of [9.5, 4.5, -0.5, -5.5]) place('piso', x, z, 0.16, -0.16, 0, 6, 5)
    if (Math.abs(x) < 4) place('plataforma', x, -6.7, 1.65, -0.03, 0, 2.75, 2.85)
    place('pared', x, -5.03, 1.54, -0.04, 0, 6, 0.14)
    place('pared', x, -11.6, 2.1, 1.31, 0, 6, 0.45)
  }
  place('temple', 0, -19, 8.3, 1.45, 0, 18, 14)
  place(
    'escaleras',
    0,
    (stairs.front + stairs.back) / 2,
    stairs.height,
    stairs.bottom,
    0,
    stairs.width,
    stairs.front - stairs.back,
  )
  for (const side of [-1, 1]) {
    for (const z of [-8.3, -2.8, 3.2, 9.2]) {
      place('pared', side * 12.1, z, 1.15, floor(12, z), Math.PI / 2, 6.1, 0.32)
    }
    for (const z of [-3.7, 1.8, 7.7]) column(side * 4.2, z, z > 4 ? 3.7 : 4.65)
    for (const z of [-8.6, -2.4, 0.9, 5.8, 10.8]) {
      place('maceta', side * 11.1, z, 1.22)
      block(side * 11.1, z, 0.85, 0.85, 1)
    }
    column(side * 3.15, -6.7, 3.9)
    column(side * 9.2, -8.9, 3.5)
    place('pared', side * 8.6, 12.2, 1.25, 0, 0, 7, 0.34)
    place('pared', side * 2.55, 12.2, 1.25, 0, 0, 5.1, 0.34)
  }
  place('statue', -8.65, 1.05, 4.55, 0.51, Math.PI * 0.7)
  place('pedestal', -8.65, 1.05, 0.62, 0, 0, 2.15, 1.6)
  block(-8.65, 1.05, 1.9, 1.65, 5)
  for (const x of [6.8, 9.7]) for (const z of [-2.6, 1.9]) column(x, z, 3.15)
  place('pedestal', 2.85, 5.95, 1.1)
  block(2.85, 5.95, 1.05, 0.9, 1.1)
  place('icono', 2.85, 5.95, 0.9, 1.14)
  for (const [x, z] of [
    [8, 8],
    [9.7, 8.1],
    [8, 9.65],
  ]) {
    place('barril', x, z, 1.38)
    block(x, z, 1.2, 1.2, 1.38)
  }
  place('yunque', -8.3, 8.15, 1.14)
  place('martillo', -8.2, 8.15, 0.87, 1.08)
  place('arma', -9.8, 8, 1.91, 0)
  block(-8.5, 8.15, 2.9, 1.1, 1.65)
  place('calendar', 0, -10.75, 4.4, 1.52, Math.PI / 2)
  block(0, -10.8, 4.25, 1.25, 4.4)
  // Split the source mesh once. Each cloned chest now has an independent hinge.
  hingeLid(assets.get('cofre')!)
  const portal = createPortal()
  scene.add(portal.group)
  const chest = place('cofre', -2.48, 2.83, 1.48, 0, 0.38)
  block(-2.48, 2.83, 1.17, 1.23, 1.45)
  const lid = chest.getObjectByName('lidHinge')!
  lid.rotation.x = 1.81
  const seal = chest.getObjectByName('sello')
  points.set('cofre', new T.Vector3(-2.48, 0, 2.83))

  const ringGeo = new T.TorusGeometry(0.49, 0.018, 6, 40)
  const gold = new T.MeshBasicMaterial({ color: 0xffcf59 })
  const jade = new T.MeshBasicMaterial({ color: 0x74ffda })
  const flameGeo = new T.OctahedronGeometry(0.22, 1)
  const amber = new T.MeshBasicMaterial({ color: 0xff6916 })
  function torch(id: Torch, x: number, z: number) {
    const y = floor(x, z)
    place('pedestal', x, z, 1.05)
    place('antorcha', x, z, 0.54, y + 1)
    block(x, z, 0.92, 0.92, 1.42)
    points.set(id, new T.Vector3(x, y, z))
    const fire = new T.Group()
    fire.position.set(x, y + 1.53, z)
    scene.add(fire)
    const ring = new T.Mesh(ringGeo, gold)
    ring.rotation.x = Math.PI / 2
    fire.add(ring)
    for (let i = 0; i < 4; i++) {
      const flame = new T.Mesh(flameGeo, i === 0 ? gold : amber)
      flame.position.set(i === 0 ? 0 : 0.15 * Math.cos(i * 2), 0.3, i === 0 ? 0 : 0.15 * Math.sin(i * 2))
      fire.add(flame)
    }
    const glow = new T.PointLight(0xff8527, 0, 5)
    glow.position.y = 0.55
    fire.add(glow)
    fires.set(id, fire)
  }
  torch('estatua', -7.7, 3)
  torch('pilares', 8.25, -0.3)
  torch('terraza', 0, -7.45)
  const symbols = (['estatua', 'terraza', 'pilares'] as const).map((id, i) => {
    const gem = new T.Mesh(flameGeo, jade)
    gem.position.set((i - 1) * 0.74, 4.48, -9.93)
    scene.add(gem)
    return { id, gem }
  })
  const halo = new T.Mesh(ringGeo, jade)
  halo.position.set(-2.48, 0.08, 2.83)
  halo.scale.setScalar(1.82)
  halo.rotation.x = Math.PI / 2
  scene.add(halo)
  function update(state: Progress, active: boolean) {
    portal.group.visible = active
    if (active) points.set('portal', new T.Vector3(portal.group.position.x, 0, portal.group.position.z))
    else points.delete('portal')
    const open = unlocked(state)
    if (seal) seal.visible = open
    halo.visible = open && !active
    symbols.forEach(({ id, gem }) => (gem.visible = state.lit.includes(id)))
    for (const [id, f] of fires) {
      const lit = state.lit.includes(id)
      f.children.forEach((v, i) => (v.visible = i === 0 ? !lit : lit))
    }
    for (const [id, item] of items) item.visible = !state.found.includes(id)
  }
  function animate(t: number, p: T.Vector3, state: Progress, dt: number) {
    lid.rotation.x = T.MathUtils.damp(lid.rotation.x, points.has('portal') ? 0 : 1.81, 6, dt)
    if (portal.group.visible) portal.animate(t)
    for (const f of fires.values()) {
      f.children[0].position.y = 0.15 + 0.06 * Math.sin(3 * t)
      for (let i = 1; i <= 4; i++)
        f.children[i].scale.set(0.83, (i === 1 ? 2 : 1.28) + 0.36 * Math.sin(t * 10 + i * 8), 0.83)
      ;(f.children[5] as T.PointLight).intensity = 6 + Math.sin(t * 12)
    }
    for (const id of Object.keys(hiding) as Bottle[]) {
      if (state.found.includes(id)) continue
      const [x, z] = hiding[id]
      if (!requested.has(id) && Math.hypot(p.x - x, p.z - z) < 8.5 && (retry.get(id) || 0) < t) {
        requested.add(id)
        load(id)
          .then(() => {
            const y = floor(x, z)
            const item = place(id, x, z, 0.78, y + 0.34)
            const ring = new T.Mesh(ringGeo, jade)
            ring.rotation.x = Math.PI / 2
            ring.scale.setScalar(0.35 / item.scale.x)
            item.add(ring)
            items.set(id, item)
            points.set(id, new T.Vector3(x, y, z))
          })
          .catch(() => {
            requested.delete(id)
            retry.set(id, t + 12)
            warn()
          })
      }
      const item = items.get(id)
      if (item) {
        item.rotation.y = t * 0.85
        item.position.y = floor(x, z) + 0.31 + 0.085 * Math.sin(2.5 * t + x)
      }
    }
  }
  function camera(cam: T.Vector3, player: T.Vector3) {
    // Occlusion only affects rendering. The active portal and the open chest persist.
    const center = portal.group.position
    const t = (center.z - player.z) / (cam.z - player.z)
    const blocksView = t > 0 && t < 1 && Math.abs(player.x + (cam.x - player.x) * t - center.x) < 2.15
    portal.group.visible = points.has('portal') && !blocksView
  }
  return { points, obstacles, update, animate, camera }
}
