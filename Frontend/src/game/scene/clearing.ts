import * as T from 'three'
import { randomAt } from './generation'
import { createPortal } from './portal'
import { growth, type Farm } from '../farm/model'
import { stations, stationIds, type Station } from '../farm/navigation'

const bark = 0x71452e,
  ochre = 0xcb8333,
  jade = 0x177269,
  straw = 0xcb9141

export function clearing(assets: Map<string, T.Group>, mobile: boolean) {
  const scene = new T.Scene()
  scene.background = new T.Color(0xffe2ad)
  scene.fog = new T.FogExp2(0xf6dca8, 0.035)
  const rand = randomAt(734, 1, 0)
  const obstacles: T.Box3[] = []
  const matte = new T.MeshStandardMaterial({ flatShading: true, side: T.DoubleSide })
  const cube = new T.BoxGeometry(),
    rock = new T.DodecahedronGeometry(1),
    log = new T.CylinderGeometry(1, 1, 1, 10),
    roof = new T.CylinderGeometry(0.26, 1, 1, 4)
  const leaf = new T.BufferGeometry()
  leaf.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0, 0, -0.2, 0.2, 0.43, 0, 0.29, 0.5, 0.2, 0.2, 0.43, 0, -0.14, 1], 3),
  )
  leaf.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3])
  leaf.computeVertexNormals()
  const batches = new Map<T.BufferGeometry, { m: T.Matrix4; c: number }[]>()
  const dummy = new T.Object3D()
  function put(
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    pitch = 0,
    roll = 0,
  ) {
    dummy.position.set(x, y, z)
    dummy.scale.set(w, h, d)
    dummy.rotation.set(pitch, yaw, roll, 'YXZ')
    dummy.updateMatrix()
    if (!batches.has(g)) batches.set(g, [])
    batches.get(g)!.push({ m: dummy.matrix.clone(), c })
  }
  function prop(key: string, x: number, y: number, z: number, h: number, angle = 0) {
    const group = new T.Group(),
      obj = assets.get(key)!.clone()
    const b = new T.Box3().setFromObject(obj, true),
      mid = b.getCenter(new T.Vector3())
    obj.position.sub(new T.Vector3(mid.x, b.min.y, mid.z))
    group.add(obj)
    group.scale.setScalar(h / (b.max.y - b.min.y))
    group.rotation.y = angle
    group.position.set(x, y, z)
    scene.add(group)
    return group
  }
  const ground = new T.PlaneGeometry(80, 80, 100, 100)
  ground.rotateX(-Math.PI / 2)
  const pos = ground.attributes.position,
    colors = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      r = Math.hypot(x, z)
    const path = Math.min(
      ...stationIds.map((key) => {
        const [a, b] = stations[key],
          u = T.MathUtils.clamp((a * x + b * z) / (a * a + b * b), 0, 1)
        return Math.hypot(x - u * a, z - u * b)
      }),
    )
    const tint = new T.Color(0x688836)
      .lerp(new T.Color(0xd7a568), 1 - T.MathUtils.smoothstep(Math.min(r - 4, path), 0.4, 2))
      .multiplyScalar(0.73 + rand() * 0.32)
    colors.push(tint.r, tint.g, tint.b)
    if (r > 14) pos.setY(i, (r - 14) * (0.15 + rand() * 0.5))
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  ground.computeVertexNormals()
  const floor = new T.Mesh(ground, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }))
  floor.receiveShadow = true
  scene.add(floor)
  const greens = [0x245b31, 0x49782d, 0x6a9a38, 0x20905e]
  for (let i = 0; i < (mobile ? 85 : 140); i++) {
    const a = i * 2.4,
      r = 13 + rand() * 12,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      h = 4 + rand() * 10
    if (z < -10 && Math.abs(x) < 4) continue
    put(log, bark, x, h / 2, z, 0.23, h, 0.23, a)
    if (i % 3)
      for (let n = 0; n < 9; n++)
        put(leaf, greens[n % 4], x, h, z, 3, 3, 3 + rand() * 2, a + n * 0.7, rand() * 0.65 - 0.32)
    else put(rock, greens[i % 4], x, h, z, 3, 2.6, 3)
  }
  for (let i = 0; i < 215; i++) {
    const a = i * 2.4,
      r = 10.8 + rand() * 4,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r
    for (let j = 0; j < 7; j++) put(leaf, greens[j % 4], x, -0.15, z, 1, 1, 1 + rand(), a + j, -rand() * 1.2)
    if (i % 3 === 0) put(rock, 0x59614e, x, 0, z, 1, rand(), 1)
  }
  prop('temple', 0, 0, -22, 11)
  for (const s of [-1, 1]) {
    prop('pilar', s * 3.6, 0, -11, 4.5)
    prop('maceta', s * 2, 0, 9.5, 1.6)
    for (let k = -10; k <= 10; k += 2) {
      put(log, bark, s * 10.6, 0.63, k, 0.12, 1.34, 0.12)
      put(log, ochre, s * 10.6, 1.18, k, 0.14, 0.14, 0.14)
      if (k !== 10) for (const y of [0.48, 0.96]) put(cube, bark, s * 10.6, y, k + 1, 0.11, 0.12, 2)
    }
  }
  const portal = createPortal()
  portal.group.position.set(0, 1.7, 10)
  portal.group.visible = true
  scene.add(portal.group)
  function shelter(x: number, z: number, w: number, d: number) {
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        put(log, bark, x + a * w * 0.44, 1.56, z + b * d * 0.43, 0.11, 3.12, 0.11)
        put(log, ochre, x + a * w * 0.44, 2.72, z + b * d * 0.43, 0.135, 0.22, 0.135)
      }
    for (let j = 0; j < 3; j++)
      put(
        roof,
        [bark, straw, ochre][j],
        x,
        3.34 + j * 0.17,
        z,
        w * 0.86 - j * 0.19,
        1.23,
        d * 0.86 - j * 0.19,
        Math.PI / 4,
      )
    put(cube, jade, x, 2.88, z, w + 0.4, 0.19, d + 0.4)
  }
  shelter(-8, 2, 3, 3)
  shelter(8, 2, 3, 3)
  shelter(3, -7.5, 7, 3.1)
  prop('yunque', -8, 0, 2, 1.15)
  prop('martillo', -8, 1.15, 2, 0.46)
  prop('barril', 8, 0, 2, 1.35)
  prop('barril', 8.85, 0, 1.25, 1.28)
  for (let i = 0; i < 4; i++) put(log, [jade, 0x99441c][i % 2], 7.75 + i * 0.17, 1.53, 2, 0.076, 0.35, 0.076)
  put(log, 0x8d4930, -3, 0.47, -8, 1.46, 0.94, 1.46)
  put(rock, 0xcf6a36, -3, 0.95, -8, 1.48, 1.06, 1.48)
  put(log, bark, -3, 2, -8, 0.33, 1.25, 0.33)
  put(cube, 0x361c1a, -3, 0.51, -6.59, 0.98, 0.89, 0.16)
  put(cube, 0xff9a27, -3, 0.35, -6.48, 0.73, 0.35, 0.14)
  put(log, 0x6b5948, 1, 0.35, -8, 1.29, 0.7, 1.29)
  const wheel = new T.Mesh(
    new T.CylinderGeometry(0.79, 0.79, 0.55, 18),
    new T.MeshStandardMaterial({ color: 0x9e9278, flatShading: true }),
  )
  wheel.position.set(1, 1.48, -8)
  wheel.rotation.x = Math.PI / 2
  wheel.castShadow = true
  scene.add(wheel)
  put(log, bark, 1, 1.48, -8, 0.13, 1.55, 0.13, 0, Math.PI / 2)
  put(log, bark, 5, 0.75, -7, 1, 1.5, 1)
  for (const y of [0.26, 1.32]) put(log, 0xd9943d, 5, y, -7, 1.04, 0.13, 1.04)
  put(log, 0xeac979, 5, 1.5, -7, 0.91, 0.03, 0.91)
  put(log, 0x6f4530, 8, 0.35, -3, 1, 0.7, 1)
  put(rock, 0xd57a37, 8, 1.36, -3, 0.84, 1, 0.84)
  put(log, ochre, 8, 2.4, -3, 0.19, 1.2, 0.19)
  put(log, ochre, 7.4, 2.94, -3, 0.13, 1.42, 0.13, 0, 0, Math.PI / 2)
  put(log, ochre, 6.8, 2.43, -3, 0.11, 1, 0.11)
  const supplies = new T.Group()
  scene.add(supplies)
  for (let i = 0; i < 6; i++) {
    const m = new T.Mesh(i < 3 ? log : rock, new T.MeshStandardMaterial({ color: i < 3 ? bark : 0x897b68 }))
    m.position.set(-5 + (i < 3 ? -0.31 : 0.42), 0.19 + (i % 3) * 0.31, 6)
    m.rotation.x = Math.PI / 2
    m.scale.set(0.28, i < 3 ? 1.8 : 0.45, 0.24)
    m.castShadow = true
    supplies.add(m)
  }
  const fence = new T.Mesh(cube, new T.MeshStandardMaterial({ color: bark }))
  fence.position.set(-5, 0.65, 7.3)
  fence.scale.set(3, 0.27, 0.16)
  scene.add(fence)
  const plants = Array.from({ length: 6 }, (_, i) => {
    const x = -7.52 + (i % 3) * 1.53,
      z = -3.84 + Math.floor(i / 3) * 1.69
    put(cube, 0x714029, x, 0.06, z, 1.44, 0.17, 1.54)
    const plant = new T.InstancedMesh(leaf, matte, 26)
    plant.position.set(x, 0.16, z)
    plant.castShadow = true
    for (let j = 0; j < 26; j++) {
      dummy.position.set(0, 0, 0)
      dummy.rotation.set(-0.27 - j * 0.044, j * 2.4, 0, 'YXZ')
      dummy.scale.set(0.58, 0.42, 0.73 + rand() * 0.22)
      dummy.updateMatrix()
      plant.setMatrixAt(j, dummy.matrix)
    }
    scene.add(plant)
    return plant
  })
  const signs = new Map<Station, T.Sprite>()
  for (const key of stationIds) {
    const [x, z, title] = stations[key]
    const board = document.createElement('canvas')
    board.width = 384
    board.height = 90
    const ctx = board.getContext('2d')!
    ctx.fillStyle = '#092c2aea'
    ctx.strokeStyle = '#f6cf83'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.roundRect(4, 4, 376, 82, 36)
    ctx.fill()
    ctx.stroke()
    ctx.font = 'bold 43px system-ui'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff4cb'
    ctx.fillText(title, 192, 60)
    const texture = new T.CanvasTexture(board)
    texture.colorSpace = T.SRGBColorSpace
    const sign = new T.Sprite(new T.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false }))
    sign.renderOrder = 6
    sign.position.set(x, key === 'field' || key === 'gather' ? 2.1 : 3.18, z)
    signs.set(key, sign)
    scene.add(sign)
    if (key === 'exit') continue
    const w = key === 'field' ? 2.24 : key === 'gather' ? 1.2 : 1.45
    obstacles.push(new T.Box3(new T.Vector3(x - w, 0, z - 1.54), new T.Vector3(x + w, 3.1, z + 1.54)))
  }
  for (const [geo, items] of batches) {
    const mesh = new T.InstancedMesh(geo, matte, items.length)
    items.forEach(({ m, c }, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new T.Color(c))
    })
    mesh.castShadow = geo !== leaf
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const particles = new T.BufferGeometry()
  particles.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 540 }, (_, i) => (i % 3 === 1 ? rand() * 6 : rand() * 24 - 12)),
      3,
    ),
  )
  const flies = new T.Points(particles, new T.PointsMaterial({ color: 0xfff299, size: 0.042 }))
  scene.add(flies)
  function animate(f: Farm, t: number, now: number, p: T.Vector3, goal: Station, battle: boolean) {
    portal.animate(t)
    flies.rotation.y = t * 0.032
    wheel.rotation.z = f.damage === 'Molino' ? 0.6 : t * 0.26
    wheel.rotation.y = f.damage === 'Molino' ? 0.7 : 0
    fence.rotation.z = f.damage === 'Cerca' ? -0.4 : 0
    supplies.visible = f.supplies <= now
    let near: Station | null = null,
      distance = 3.35
    for (const [key, sign] of signs) {
      const [x, z] = stations[key],
        d = Math.hypot(p.x - x, p.z - z)
      if (d < distance) {
        distance = d
        near = key
      }
      sign.visible = !battle && (key === goal || d < 5.1)
      sign.scale.setScalar(Math.min(1, d * 0.085 + 0.48)).multiply(new T.Vector3(2.9, 0.68, 1))
      sign.material.color.setHex(key === goal ? 0xffffff : 0x9ce7da)
    }
    plants.forEach((plant, i) => {
      const plot = f.plots[i]
      plant.visible = !!plot
      if (!plot) return
      plant.scale.setScalar(0.26 + Math.floor(growth(plot, now) * 4) * 0.19)
      if (plant.userData.kind !== plot.kind) {
        plant.userData.kind = plot.kind
        for (let n = 0; n < plant.count; n++)
          plant.setColorAt(
            n,
            new T.Color(
              [0x278574, 0x619743, 0x31717d, 0x73a898, 0x8fa643, 0x55847b][plot.kind],
            ).multiplyScalar(0.72 + n * 0.028),
          )
        if (plant.instanceColor) plant.instanceColor.needsUpdate = true
      }
    })
    return near
  }
  return { scene, obstacles, animate }
}
