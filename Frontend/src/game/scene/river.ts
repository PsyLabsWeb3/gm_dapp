import { roles, hostOffset, type Role } from '../progress/quests.ts'
import * as T from 'three'
import { cottagePoint, bank, deck, randomAt, settlement, cliff, size } from './generation.ts'
import { bridge, canoe, cottage, face, garden, macaw, resident, sculpt, vessel } from './craft.ts'

type Block = (x: number, y: number, z: number, w: number, d: number, h: number) => void
type Height = (x: number, z: number) => number

// A shared strip for each river segment. The riverbed cuts the silhouette
// into the banks. Animate highlights in tile coordinates to survive recentering.
function current() {
  const clock = { value: 0 }
  const material = new T.MeshStandardMaterial({ roughness: 0.31, metalness: 0.09 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.riverTime = clock
    shader.vertexShader =
      'varying vec2 stream;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n stream = uv;')
    shader.fragmentShader =
      'varying vec2 stream; uniform float riverTime;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      vec2 p = stream * vec2(6.2831853, 10.0);
      float t = riverTime;
      float flow = sin(p.x * 4.0 - t + p.y * 6.0) + sin(p.x * 9.0 - t * 1.7 + sin(p.y * 4.0));
      float glint = sin(p.y * 12.0 + flow * 1.3 + sin(p.x * 6.0 - t * 1.1));
      float edge = smoothstep(1.5,3.6,abs(p.y - 5.0 + .84*sin(p.x - 3.14159)));
      diffuseColor.rgb = mix(vec3(.009,.165,.183),vec3(.063,.47,.36),edge) * (.9 + flow*.067);
      diffuseColor.rgb += vec3(.41,.76,.64)*smoothstep(.92,.995,glint)*smoothstep(.54,1.86,flow);
    `,
      )
  }
  return { clock, material }
}

export function riverside() {
  const s = sculpt()
  const water = current()
  const matte = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })
  const marker = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  const plane = new T.PlaneGeometry(size, 10).rotateX(-Math.PI / 2)
  const span = bridge(s),
    boat = canoe(s),
    field = garden(s),
    bird = macaw(s)
  const huts = [cottage(s, 0xb94724), cottage(s, 0x17766a)]
  const people = new Map(roles.map((role) => [role, resident(s, role)]))
  const heads = [face(s, false), face(s, true)]
  vessel(s, 0, 0, 0.93)
  vessel(s, 0.53, 0.33, 0.67)
  vessel(s, 0.65, -0.21, 0.46)
  const pottery = s.finish()
  // Conversation marker with an ellipsis. It turns toward the approaching player.
  s.oval(0xffdb89, 0, 0, 0, 0.256, 0.167, 0.049)
  s.point(0xffdb89, -0.076, -0.137, 0, 0.065, 0.08, 0.026, 0, 0, -0.36)
  for (const a of [-1, 0, 1]) s.oval(0x143b36, a * 0.092, 0, 0.048, 0.023, 0.023, 0.015)
  const bubble = s.finish()
  // One half of a blue butterfly, mirrored at the hinge.
  for (const a of [-1, 1]) {
    s.oval(0x132437, 0.077, 0, a * 0.037, 0.094, 0.008, 0.061, 0, -a * 0.31)
    s.oval(a > 0 ? 0x17d1ff : 0x147af3, 0.065, 0, a * 0.036, 0.079, 0.013, 0.052, 0, -a * 0.31)
  }
  const butterfly = s.finish()
  const shared = [
    butterfly,
    span,
    boat,
    field,
    bird.body,
    bird.wing,
    ...huts,
    ...people.values(),
    ...heads,
    pottery,
    bubble,
    plane,
  ]
  function build(group: T.Group, seed: number, i: number, j: number, height: Height, block: Block) {
    const rand = randomAt(seed + 421, i, j)
    const actors: { role: Role; body: T.Mesh; head: T.Mesh; icon: T.Mesh }[] = []
    const village = settlement(seed, i, j)
    const bluff = cliff(seed, i, j)
    const river = j % 4 === 0
    function add(
      geometry: T.BufferGeometry,
      x: number,
      y: number,
      z: number,
      angle = 0,
      material: T.Material = matte,
    ) {
      const mesh = new T.Mesh(geometry, material)
      mesh.position.set(x, y, z)
      mesh.rotation.y = angle
      mesh.receiveShadow = material !== marker
      mesh.castShadow = material === matte
      group.add(mesh)
      return mesh
    }
    let parrot, dugout
    if (river) {
      add(plane, 0, 0, -16, 0, water.material)
      add(span, 0, deck, -16)
      for (const side of [-1, 1]) block(1.34 * side, 0, -16, 0.126, 9.45, deck + 1.08)
      if (village) dugout = add(boat, village.side * 5.6, 0.015, -14.28, 0.076)
      const body = add(bird.body, 1.34, deck + 1.27, -11.3, -0.8)
      const wings = [-1, 1].map((a) => {
        const mesh = new T.Mesh(bird.wing, matte)
        mesh.position.set(a * 0.079, 0.04, 0)
        mesh.scale.x = a
        mesh.castShadow = true
        body.add(mesh)
        return mesh
      })
      parrot = { body, wings, lift: 0 }
      for (let k = 0; k < 104; k++) {
        const x = rand() * 31 - 15.5
        if (Math.abs(x) < 1.8) continue
        const side = k % 2 ? 1 : -1
        const z = -16 + 0.84 * Math.sin((x * Math.PI) / 16) + side * (2.7 + rand() * 1.11)
        if (village && side === 1 && x * village.side > 3 && x * village.side < 8.2) continue
        const r = 0.08 + rand() * 0.36
        s.oval(k % 3 ? 0x7d8067 : 0xc3b88f, x, -0.052, z, r * 1.3, r, r, 0.18, x)
        if (k % 3 === 0) {
          for (let n = -2; n <= 2; n++)
            s.point(
              n % 2 ? 0x558629 : 0xb4b23d,
              x + n * 0.077,
              0.32,
              z,
              0.056,
              0.39 + rand() * 0.33,
              0.06,
              0.14 * n,
              x,
              0.16 * n,
            )
        } else if (k % 5 === 0) {
          s.rod(0x589340, x, 0.023, z - side * 0.76, 0.226, 0.027, 0.193)
          for (let n = 0; n < 5; n++)
            s.point(
              0xffeec4,
              x + 0.065 * Math.sin(n * 1.26),
              0.108,
              z - side * 0.76 + 0.065 * Math.cos(n * 1.26),
              0.056,
              0.098,
              0.047,
              0.72,
              n * 1.26,
            )
        }
      }
    }
    if (village) {
      const { side, south } = village
      const angle = (-side * Math.PI) / 2
      for (const k of [-1, 1]) {
        const { x, z } = cottagePoint(side, k)
        add(huts[k * (south ? 1 : -1) > 0 ? 1 : 0], x, bank, z, angle)
        block(x, bank - 0.22, z, 4.14, 5.1, 4.95)
        add(pottery, x - side * 2.45, bank, z + side * 1.82, angle)
        block(x - side * 2.54, bank, z + side * 2.04, 0.78, 1.03, 0.85)
      }
      add(field, side * 12.36, bank, south ? 9.71 : -9.71, Math.PI / 2)
      function local(role: Role) {
        const { x, z } = hostOffset(role, side)
        const body = add(people.get(role)!, x, bank, z, angle)
        const head = add(heads[Number(role === 'milpera' || role === 'alfarera')], x, bank + 1.565, z, angle)
        const icon = add(bubble, x, bank + 2.18, z, angle, marker)
        actors.push({ role, body, head, icon })
        block(x, bank, z, 0.47, 0.46, 1.79)
      }
      local(south ? 'milpera' : 'canoero')
      local(south ? 'alfarera' : 'tejedor')
      // Textile stretched over a wooden frame.
      if (!south) {
        for (const a of [-1, 1]) s.rod(0x623418, side * 9.1, bank + 0.86, -6.24 + a * 0.83, 0.05, 1.72, 0.05)
        s.rod(0x59361e, side * 9.1, bank + 1.56, -6.24, 0.052, 2, 0.052, Math.PI / 2)
        for (let k = 0; k < 23; k++)
          s.box(
            [0xbe3823, 0xf8d698, 0x206357, 0x206357, 0xe4a138][k % 5],
            side * 9.1,
            bank + 1.55 - k * 0.055,
            -6.24,
            0.061,
            0.056,
            1.45,
          )
        block(side * 9.1, bank, -6.24, 0.16, 1.76, 1.74)
      }
    }
    if (bluff) {
      const { side, end } = bluff
      for (let k = 0; k < 6; k++) {
        const x = side * (8.9 + k * 1.19),
          z = end * (8.37 + rand() * 1.28)
        const base = height(x, z),
          h = 2.18 + 3.6 * Math.sin((k + 0.46) * 0.51) + rand() * 1.3
        const w = 1.99 + rand() * 0.83,
          d = 3.2 + rand() * 1.52
        block(x, base - 2, z, w * 0.91, d * 0.93, h + 2)
        for (let l = 0; l < 4; l++) {
          const off = l === 0 ? -1.15 : l * h * 0.25
          const stretch = l === 0 ? 2.32 + h * 0.23 : h * 0.25 + 0.24
          s.rod(
            [0x64654e, 0x858572, 0xaca486, 0xc0b895][l],
            x,
            base + off + stretch * 0.5 - 0.17,
            z,
            w * 0.55,
            stretch,
            d * 0.56,
            0.045 * rand(),
            0.15 * rand(),
            0.092 * rand(),
          )
        }
        s.oval(0x4d7027, x, base + h, z, w * 0.66, 0.41, d * 0.64)
        for (let n = 0; n < 8; n++) {
          const a = rand() * Math.PI * 2
          s.point(
            n % 2 ? 0x416520 : 0x82a12b,
            x + 0.86 * Math.sin(a),
            base + h + 0.18,
            z + 1.7 * Math.cos(a),
            0.15,
            0.117,
            0.88,
            0.66,
            a,
          )
        }
        // Trailing vines and broken stone ledges along both faces.
        for (const a of [-1, 1]) {
          const edgeZ = z + a * d * 0.54
          const length = h * (0.35 + rand() * 0.55)
          s.rod(0x335531, x, base + h - length * 0.5, edgeZ, 0.034, length, 0.034)
          for (let m = 0; m < length; m += 0.23)
            s.point(
              m % 1 < 0.5 ? 0x527b27 : 0x284f24,
              x + 0.086 * Math.sin(m * 14),
              base + h - m,
              edgeZ,
              0.103,
              0.2,
              0.039,
              0.28 * a,
              0,
              0.77 * Math.sin(m * 14),
            )
          s.oval(
            0x938873,
            x + 0.19,
            base + 0.33 * h,
            edgeZ - a * 0.42,
            w * 0.61,
            0.55,
            0.8,
            0.24,
            rand() * 0.32,
          )
        }
        const bx = x - side * 0.23,
          bz = z - end * (d * 0.53 + 0.24)
        const r = 0.42 + rand() * 0.57,
          y = height(bx, bz)
        s.oval(0x89866b, bx, y, bz, r * 1.24, r, r, 0.18, k)
        block(bx, y - 0.53, bz, r * 1.6, r * 1.5, r + 1)
      }
    }
    const decor = bluff || river || (village && !village.south) ? s.finish() : null
    if (decor) add(decor, 0, 0, 0)
    const swarm = new T.Group()
    if (village || rand() < 0.45) {
      const bx = (village?.side ?? 1) * 5.3,
        bz = village ? 5.8 : 9.64
      swarm.position.set(bx, height(bx, bz) + 1.11, bz)
      for (let n = 0; n < 3; n++) {
        const insect = new T.Group()
        for (const a of [-1, 1]) {
          const wing = new T.Mesh(butterfly, matte)
          wing.scale.x = a
          insect.add(wing)
        }
        swarm.add(insect)
      }
      group.add(swarm)
    }
    const birdHere = parrot,
      boatHere = dugout
    function update(t: number, dt: number, x: number, z: number) {
      if (swarm.children.length) {
        swarm.visible = Math.hypot(x - swarm.position.x, z - swarm.position.z) < 16
        if (swarm.visible)
          swarm.children.forEach((insect, n) => {
            const phase = t * (1 + n * 0.17) + n * 2
            insect.position.set(1.17 * Math.sin(phase), 0.43 * Math.cos(phase * 2.3), 0.92 * Math.cos(phase))
            insect.rotation.y = phase + Math.PI / 2
            const beat = 0.52 + 0.74 * Math.sin(phase * 21)
            insect.children[0].rotation.z = -beat
            insect.children[1].rotation.z = beat
          })
      }
      let speaker
      for (const { body, head, icon, role } of actors) {
        const dx = x - body.position.x,
          dz = z - body.position.z
        const dist = Math.hypot(dx, dz),
          yaw = Math.atan2(dx, dz)
        body.rotation.y = dist < 4.6 ? yaw : (-Math.sign(body.position.x) * Math.PI) / 2
        head.rotation.y = body.rotation.y + 0.09 * Math.sin(t * 1.6 + body.position.z)
        head.rotation.x = 0.053 * Math.sin(t * 2)
        icon.rotation.y = yaw
        icon.visible = dist < 15
        icon.position.y = bank + 2.2 + 0.055 * Math.sin(3 * t)
        if (dist < 2.52) speaker = { role, head, icon, i, j }
      }
      if (boatHere) {
        boatHere.position.y = 0.029 * Math.sin(t * 1.61)
        boatHere.rotation.x = 0.057 * Math.sin(t * 1.4)
      }
      if (birdHere) {
        const { body, wings } = birdHere
        const flight = Math.hypot(x - 1.34, z + 11.3) < 5
        birdHere.lift = T.MathUtils.damp(birdHere.lift, flight ? 1 : 0, 2.7, dt)
        const f = birdHere.lift
        body.position.set(
          1.34 + f * (3 + 2.5 * Math.sin(t)),
          deck + 1.27 + f * (2.2 + 0.44 * Math.cos(3 * t)),
          -11.3 - f * (3.4 + 2.2 * Math.cos(t)),
        )
        body.rotation.y = -0.8 * (1 - f) + f * (Math.PI / 2 - t)
        body.rotation.x = -0.49 * (1 - f) + 0.087 * Math.sin(4 * t)
        wings.forEach(
          (wing, k) => (wing.rotation.z = (k ? 1 : -1) * (-1.35 * (1 - f) + f * 0.86 * Math.sin(18 * t))),
        )
      }
      return speaker
    }
    return { update, dispose: () => decor?.dispose() }
  }
  return {
    build,
    clock: water.clock,
    dispose() {
      for (const resource of [...shared, matte, marker, water.material]) resource.dispose()
    },
  }
}
