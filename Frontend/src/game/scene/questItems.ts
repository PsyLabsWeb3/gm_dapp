import * as T from 'three'
import { sculpt } from './craft'
import { roles, pickups, hostPoint, recipient, ready, type Journal, type Pickup } from '../progress/quests'

export function questItems(scene: T.Scene, seed: number) {
  const s = sculpt()
  s.oval(0xffad22, 0, 0, 0, 0.146, 0.332, 0.146)
  for (let n = 0; n < 8; n++) {
    const t = (n * Math.PI) / 4
    for (let k = -2; k <= 2; k++)
      s.oval(
        k % 2 ? 0xffc027 : 0xffdf69,
        0.113 * Math.cos(t),
        k * 0.09,
        0.113 * Math.sin(t),
        0.05,
        0.055,
        0.05,
      )
  }
  for (const a of [-1, 1]) s.point(0x67a735, 0.123 * a, -0.16, 0, 0.105, 0.258, 0.098, 0, 0, -a * 0.51)
  const maize = s.finish()
  s.rod(0xb17032, 0, 0, 0, 0.044, 1.46, 0.044)
  s.oval(0x127988, 0, -0.54, 0, 0.16, 0.33, 0.061)
  s.box(0xfbd476, 0, -0.47, 0, 0.294, 0.052, 0.115)
  s.rod(0x78462c, 0, 0.74, 0, 0.053, 0.29, 0.053, 0, 0, Math.PI / 2)
  const paddle = s.finish()
  const paint = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true })
  const glow = new T.MeshBasicMaterial({ color: 0xffce55, toneMapped: false })
  const ring = new T.TorusGeometry(0.51, 0.025, 5, 32)
  const gem = new T.OctahedronGeometry(0.105)
  let previous: Journal | undefined
  const objects: { root: T.Group; item?: Pickup; x: number; z: number }[] = []
  function marker(x: number, z: number, item?: Pickup) {
    const root = new T.Group()
    const halo = new T.Mesh(ring, glow)
    halo.rotation.x = -Math.PI / 2
    halo.position.y = 0.07
    root.add(halo)
    if (item) {
      const cob = item.kind === 'mazorca'
      const model = new T.Mesh(cob ? maize : paddle, paint)
      model.position.y = cob ? 0.53 : 0.43
      model.rotation.z = cob ? -0.36 : 1.21
      model.castShadow = true
      const spark = new T.Mesh(gem, glow)
      spark.scale.y = 1.5
      spark.position.y = 1.24
      root.add(model, spark)
    }
    objects.push({ root, item, x, z })
    scene.add(root)
  }
  function clear() {
    for (const o of objects) o.root.removeFromParent()
    objects.length = 0
  }
  function update(
    book: Journal | undefined,
    time: number,
    ox: number,
    oz: number,
    p: T.Vector3,
    height: (x: number, z: number) => number,
  ) {
    if (book !== previous) {
      previous = book
      clear()
      const marked = new Set<string>()
      for (const role of roles) {
        const m = book?.[role]
        if (!m || m.done) continue
        for (const item of pickups(seed, role, m)) marker(item.x, item.z, item)
        if (ready(role, m)) {
          const target = hostPoint(seed, recipient(seed, role, m))!
          const key = target.x + ':' + target.z
          if (!marked.has(key)) marker(target.x, target.z)
          marked.add(key)
        }
      }
    }
    let closest: Pickup | undefined,
      range = 1.85
    for (const { root, item, x, z } of objects) {
      const d = Math.hypot(p.x + ox - x, p.z + oz - z)
      root.visible = d < 41
      if (!root.visible) continue
      root.position.set(x - ox, height(x, z), z - oz)
      if (!item) continue
      root.rotation.y = time * 0.92
      root.children[2].position.y = 1.23 + 0.086 * Math.sin(3 * time)
      if (d < range) {
        range = d
        closest = item
      }
    }
    return closest
  }
  return {
    update,
    dispose() {
      clear()
      for (const resource of [paint, glow, ring, gem, maize, paddle]) resource.dispose()
    },
  }
}
