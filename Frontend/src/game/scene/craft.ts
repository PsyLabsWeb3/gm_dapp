import * as T from 'three'
import type { Role } from '../progress/quests.ts'

// Bake the small colored parts of each model together. Each rigid part needs
// just one draw call, even for the thatch, bindings and woven borders.
export function sculpt() {
  const vertices: number[] = [],
    colors: number[] = []
  const matrix = new T.Object3D(),
    v = new T.Vector3(),
    tint = new T.Color()
  const cube = new T.BoxGeometry()
  const stone = new T.DodecahedronGeometry(1)
  const pole = new T.CylinderGeometry(1, 1, 1, 9)
  const taper = new T.CylinderGeometry(0.65, 1, 1, 10)
  const leaf = new T.OctahedronGeometry()
  function stamp(shape: T.BufferGeometry) {
    return (
      color: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rx = 0,
      ry = 0,
      rz = 0,
    ) => {
      matrix.position.set(x, y, z)
      matrix.scale.set(w, h, d)
      matrix.rotation.set(rx, ry, rz, 'YXZ')
      matrix.updateMatrix()
      tint.setHex(color)
      const pos = shape.getAttribute('position')
      for (let i = 0; i < (shape.index?.count ?? pos.count); i++) {
        v.fromBufferAttribute(pos, shape.index?.getX(i) ?? i).applyMatrix4(matrix.matrix)
        vertices.push(v.x, v.y, v.z)
        colors.push(tint.r, tint.g, tint.b)
      }
    }
  }
  function finish() {
    const mesh = new T.BufferGeometry()
    mesh.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    mesh.computeVertexNormals()
    mesh.computeBoundingSphere()
    vertices.length = colors.length = 0
    return mesh
  }
  return {
    box: stamp(cube),
    oval: stamp(stone),
    rod: stamp(pole),
    cone: stamp(taper),
    point: stamp(leaf),
    finish,
  }
}
export type Tools = ReturnType<typeof sculpt>
const bark = 0x66391e,
  palm = 0xd79944,
  jade = 0x10857b,
  clay = 0xad4623,
  cream = 0xf3dca7,
  charcoal = 0x23181a

export function cottage(s: Tools, accent: number) {
  const { box, rod, cone } = s
  box(0x8f7956, 0, 0.11, 0, 5.12, 0.28, 3.94)
  box(0xb29b73, 0, 0.24, 0, 4.95, 0.16, 3.82)
  box(0xd4ac76, 0, 1.36, 0, 4.4, 2.14, 3.25)
  box(0x311d15, 0, 1.18, 1.64, 1.16, 1.77, 0.06)
  for (const a of [-1, 1]) {
    box(accent, 1.39 * a, 0.55, 1.64, 1.7, 0.32, 0.035)
    box(cream, 1.39 * a, 0.79, 1.64, 1.7, 0.06, 0.04)
    box(accent, 2.206 * a, 0.55, 0, 0.04, 0.32, 3.28)
    for (const x of [0.61, 2.18]) rod(bark, a * x, 1.36, 1.72, 0.095, 2.24, 0.095)
    for (let j = 0; j < 11; j++) rod(0x91643b, 2.2 * a, 1.58, j * 0.31 - 1.55, 0.042, 1.67, 0.042)
    for (let j = 0; j < 6; j++) box(0x7e5128, a * (0.79 + j * 0.24), 2.24, 1.66, 0.102, 0.25, 0.07)
  }
  box(bark, 0, 2.06, 1.73, 1.63, 0.17, 0.15)
  box(bark, 0, 2.4, 1.74, 4.89, 0.16, 0.18)
  box(0xcab38d, 0, 0.15, 2.04, 1.65, 0.26, 0.45)
  // Overlapping courses of palm with a long ridge and uneven lower edge.
  for (let k = 0; k < 7; k++) {
    const f = 1 - k * 0.135
    const r = 2.76 * f
    cone([0x875121, 0xac702a, 0xc88a3b, 0xb1792c][k % 4], 0, 2.55 + k * 0.32, 0, r + 0.86, 0.77, r, 0, 0)
    for (let n = 0; n < 36; n++) {
      const t = (n * Math.PI) / 18
      s.point(
        n % 3 === 0 ? 0xf4bc61 : 0xcc8c3d,
        Math.sin(t) * (r + 0.81),
        2.29 + k * 0.32 + 0.04 * Math.sin(n * 41),
        Math.cos(t) * (r - 0.05),
        0.19,
        0.33,
        0.09,
        -0.78,
        t,
      )
    }
  }
  rod(0x936129, 0, 4.69, 0, 0.19, 2.2, 0.19, 0, 0, Math.PI / 2)
  return s.finish()
}

export function vessel(s: Tools, x: number, z: number, k: number) {
  s.oval(clay, x, k * 0.42, z, 0.36 * k, 0.44 * k, 0.36 * k)
  s.rod(0x7c321d, x, 0.78 * k, z, 0.18 * k, 0.2 * k, 0.18 * k)
  s.rod(0xda783b, x, 0.87 * k, z, 0.22 * k, 0.07 * k, 0.22 * k)
  s.rod(charcoal, x, 0.911 * k, z, 0.16 * k, 0.01 * k, 0.16 * k)
  for (const y of [0.4, 0.51]) s.rod(cream, x, k * y, z, 0.342 * k, 0.035 * k, 0.342 * k)
}

export function resident(s: Tools, role: Role) {
  const { oval, rod, cone, box } = s
  const woman = role === 'milpera' || role === 'alfarera'
  const fabric = { milpera: 0xb73120, alfarera: jade, canoero: 0x22658e, tejedor: 0x9d3823 }[role]
  const skin = 0xa25936
  for (const a of [-1, 1]) {
    rod(skin, a * 0.106, 0.32, 0, 0.074, 0.54, 0.082)
    oval(skin, a * 0.106, 0.061, 0.04, 0.088, 0.07, 0.15)
    oval(bark, a * 0.106, 0.034, 0.04, 0.1, 0.036, 0.17)
    oval(skin, a * 0.259, 1.08, 0, 0.087, 0.24, 0.096, 0, 0, 0.18 * a)
    oval(skin, a * 0.29, 0.818, 0.078, 0.068, 0.17, 0.073, -0.48)
    rod(jade, a * 0.29, 0.73, 0.127, 0.068, 0.048, 0.063, -0.48)
    oval(skin, a * 0.29, 0.665, 0.153, 0.064, 0.085, 0.062)
  }
  const bottom = woman ? 0.16 : 0.49
  cone(fabric, 0, (bottom + 0.96) / 2, 0, 0.284, 0.96 - bottom, 0.218)
  for (const y of [bottom + 0.05, bottom + 0.105]) rod(cream, 0, y, 0, 0.28, 0.022, 0.217)
  cone(cream, 0, 1.09, 0, 0.27, 0.48, 0.183, Math.PI)
  rod(fabric, 0, 0.913, 0, 0.211, 0.084, 0.155)
  rod(skin, 0, 1.38, 0, 0.091, 0.19, 0.097)
  for (let i = -3; i <= 3; i++) {
    const y = 1.27 - 0.084 * Math.cos(i * 0.48)
    box(fabric, i * 0.056, y, 0.17 - 0.005 * i * i, 0.043, 0.043, 0.022, 0, 0, 0.785)
    oval(jade, i * 0.038, y + 0.044, 0.182 - 0.003 * i * i, 0.024, 0.026, 0.021)
  }
  return s.finish()
}

export function face(s: Tools, woman: boolean) {
  const { oval, box, rod } = s,
    skin = 0xb96840
  oval(skin, 0, 0, 0.006, 0.192, 0.231, 0.186)
  oval(charcoal, 0, 0.092, -0.052, 0.207, 0.195, 0.196)
  oval(charcoal, 0, 0.155, -0.212, 0.123, 0.131, 0.125)
  if (woman) oval(charcoal, 0, -0.106, -0.154, 0.175, 0.258, 0.085)
  rod(woman ? clay : jade, 0, 0.119, -0.016, 0.207, 0.059, 0.195)
  for (const a of [-1, 1]) {
    oval(skin, 0.177 * a, -0.012, 0, 0.042, 0.069, 0.039)
    oval(jade, 0.19 * a, -0.077, 0.023, 0.036, 0.044, 0.038)
    oval(charcoal, 0.074 * a, 0.002, 0.166, 0.019, 0.021, 0.013)
    box(0x462820, 0.072 * a, 0.047, 0.165, 0.063, 0.011, 0.012, 0, 0, a * 0.1)
  }
  oval(0xaa5934, 0, -0.032, 0.18, 0.027, 0.034, 0.028)
  box(0x6e3127, 0, -0.091, 0.164, 0.067, 0.012, 0.011)
  return s.finish()
}

export function garden(s: Tools) {
  const { point, rod, oval } = s
  for (let row = -1; row <= 1; row++) {
    oval(0x82512c, row * 0.81, 0, 0, 0.5, 0.125, 2.24)
    for (let k = -2; k <= 2; k++) {
      const x = row * 0.81 + 0.08 * Math.sin(k),
        z = k * 0.76
      const h = 1.5 + 0.25 * Math.sin(k * 45 + row)
      rod(0x7d922d, x, h / 2, z, 0.026, h, 0.026)
      for (let n = 0; n < 7; n++) {
        const t = n * 2.62 + row
        point(
          n % 2 ? 0x528428 : 0x96b62d,
          x + 0.19 * Math.sin(t),
          h * (0.29 + 0.087 * n),
          z + 0.19 * Math.cos(t),
          0.1,
          0.048,
          0.36,
          -0.48,
          t,
        )
      }
      point(0xf7ba30, x + 0.08, h * 0.72, z, 0.07, 0.213, 0.079, 0, 0, -0.41)
      point(palm, x, h, z, 0.04, 0.23, 0.04)
      for (let n = 0; n < 3; n++)
        oval(0x416b29, x + 0.22 * Math.sin(n * 2), 0.15, z + 0.24 * Math.cos(n * 2), 0.31, 0.078, 0.29)
      if ((k + row) % 2 === 0) oval(0xd88222, x + 0.33, 0.17, z + 0.16, 0.19, 0.147, 0.19)
    }
  }
  return s.finish()
}

export function bridge(s: Tools) {
  const { box, rod } = s
  for (let k = 0; k < 25; k++)
    box(
      [0x9a572d, 0xb07a40, 0x955e31, 0xc08a51][k % 4],
      0,
      -0.08,
      k * 0.4 - 4.8,
      2.92 + 0.13 * Math.cos(k * 61),
      0.16,
      0.393,
    )
  for (const a of [-1, 1]) {
    box(bark, a * 1.15, -0.24, 0, 0.18, 0.26, 9.85)
    for (let n = -2; n <= 2; n++) {
      rod(bark, 1.34 * a, -0.54, n * 2.35, 0.103, 3.26, 0.103)
      for (const h of [0.24, 0.79, 0.87]) rod(0xe3ad59, 1.34 * a, h, n * 2.35, 0.116, 0.061, 0.116)
    }
    for (const h of [0.24, 0.85]) rod(0xb98544, 1.34 * a, h, 0, 0.042, 9.5, 0.042, Math.PI / 2)
  }
  return s.finish()
}

export function canoe(s: Tools) {
  for (let k = -5; k <= 5; k++) {
    const w = 0.48 - 0.014 * k * k,
      y = 0.01 * k * k
    s.box(0x58321f, k * 0.39, y, 0, 0.41, 0.13, w * 2)
    for (const a of [-1, 1]) s.box(0x905126, k * 0.39, y + 0.13, a * w, 0.415, 0.36, 0.089, 0, a * 0.07 * k)
    if (Math.abs(k) === 2) s.box(0xc78e47, k * 0.39, y + 0.24, 0, 0.24, 0.11, w * 2)
  }
  s.rod(palm, 0, 0.39, 0, 0.026, 2, 0.027, 0, 0.48, Math.PI / 2)
  s.oval(0xd08b38, 0.86, 0.39, -0.45, 0.33, 0.04, 0.112, 0, 0.48)
  return s.finish()
}

export function macaw(s: Tools) {
  s.oval(0xd41c12, 0, 0, 0, 0.139, 0.157, 0.316, 0.41)
  s.oval(0xff3420, 0, 0.152, 0.229, 0.136, 0.143, 0.143)
  for (const a of [-1, 1]) {
    s.oval(cream, a * 0.095, 0.161, 0.27, 0.046, 0.081, 0.091)
    s.oval(charcoal, a * 0.133, 0.178, 0.282, 0.015, 0.018, 0.016)
    s.point(0x116997, 0.044 * a, -0.213, -0.458, 0.066, 0.034, 0.37, -0.38)
  }
  s.oval(cream, 0, 0.135, 0.367, 0.082, 0.083, 0.071)
  s.point(charcoal, 0, 0.088, 0.398, 0.056, 0.071, 0.043)
  s.point(0xe02a12, 0, -0.225, -0.489, 0.061, 0.042, 0.432, -0.4)
  const body = s.finish()
  s.oval(0xf3220f, 0.148, 0, 0, 0.21, 0.064, 0.184)
  s.oval(0xffb807, 0.316, 0.005, -0.032, 0.163, 0.048, 0.171)
  for (let n = 0; n < 5; n++)
    s.point(
      n % 2 ? 0x1778d5 : 0x1244ab,
      0.489 - n * 0.027,
      0.011,
      0.082 - n * 0.069,
      0.278,
      0.033,
      0.058,
      0,
      0.21 + 0.092 * n,
    )
  return { body, wing: s.finish() }
}
