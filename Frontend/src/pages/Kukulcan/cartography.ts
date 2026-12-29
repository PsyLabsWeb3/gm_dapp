import {
  cottagePoint,
  reverseTemple,
  channel,
  cliff,
  meander,
  pathX,
  pathZ,
  randomAt,
  riverPeriod,
  riverZ,
  sector,
  settlement,
  site,
  size,
  trail,
} from '../../game/scene/generation'
import { revealRadius, type Atlas, type Point, type Objective } from '../../game/progress/atlas'
import type { Location } from '../../game/progress/journey'
import type { Role } from '../../game/progress/quests'

export type View = Point & { zoom: number }
export function scaleFor(width: number, height: number, zoom: number) {
  return (Math.min(width, height) / 62) * zoom
}
export const symbols = {
  village: 'M2 12 9 4h6l7 8H2Zm3 2h14v7h-5v-5h-4v5H5Z',
  temple: 'M2 21v-3h3v-4h3v-4h8v4h3v4h3v3H2ZM8 8V3h8v5h-3V5h-2v3H8Z',
  ruin: 'M3 4h7v3H3ZM4 8h5v10H4ZM14 10h7v3h-7ZM15 14h5v4h-5ZM2 19h20v2H2Z',
  shrine: 'M12 2 19 7v11h-5v-6h-4v6H5V7Zm-9 17h18v3H3Z',
  task: 'M12 1 22 12 12 23 2 12Zm0 6-4 5 4 5 4-5Z',
}
const tau = Math.PI * 2
type Ctx = CanvasRenderingContext2D
function circle(c: Ctx, x: number, y: number, r: number, ink: string) {
  c.fillStyle = ink
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
function stroke(c: Ctx, path: Path2D, color: string, width: number) {
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke(path)
}

// Each grove is drawn from a stable sector stream. Positions of paths, cliffs,
// water and crossings come from the same functions as the three-dimensional scene.
function grove(c: Ctx, seed: number, i: number, j: number, scale: number) {
  const rand = randomAt(seed + 822, i, j),
    v = settlement(seed, i, j),
    s = site(seed, i, j)
  const ridge = cliff(seed, i, j)
  const trees = []
  for (let k = 0; k < 200; k++) {
    const x = (rand() - 0.5) * size,
      z = (rand() - 0.5) * size
    const X = i * size + x,
      Z = j * size + z
    const r = 0.55 + rand() * 1.22
    if (channel(X, Z) < 4.2 || trail(X, Z) < 1.45) continue
    if (v && Math.abs(x - v.side * 10) < 5 && Math.abs(z) < 8) continue
    if (s && Math.hypot(x - s.x, z - s.z) < 4) continue
    if (ridge && x * ridge.side > 7 && Math.abs(z - ridge.end * 9) < 3) continue
    trees.push({ x, z, r })
  }
  trees.sort((a, b) => a.z - b.z)
  for (const { x, z, r } of trees) {
    const hue = rand()
    circle(c, x + 0.16, z + 0.32, r * 1.06, '#284b3799')
    circle(c, x, z, r, hue < 0.35 ? '#467750' : hue < 0.66 ? '#608944' : '#76994e')
    if (scale < 3) continue
    circle(
      c,
      x - r * 0.17,
      z - r * 0.22,
      r * 0.69,
      hue < 0.35 ? '#64935e' : hue < 0.66 ? '#95aa58' : '#a5b962',
    )
    if (r > 1.08) {
      c.beginPath()
      for (let a = 0; a < 6; a++) {
        const t = (a * tau) / 6 + hue * 3
        c.moveTo(x, z)
        c.quadraticCurveTo(
          x + 0.19 + r * 0.36 * Math.sin(t),
          z + r * 0.45 * Math.cos(t),
          x + r * 0.83 * Math.sin(t),
          z + r * 0.81 * Math.cos(t),
        )
      }
      c.strokeStyle = '#305c3f99'
      c.lineWidth = 0.11
      c.stroke()
      circle(c, x - 0.19, z - 0.24, 0.15, '#e9dc88')
    }
  }
  if (ridge) {
    for (let k = 0; k < 6; k++) {
      const x = ridge.side * (8.9 + 1.19 * k),
        z = ridge.end * (8.37 + rand() * 1.28)
      for (const offset of [1, 0]) {
        c.fillStyle = offset ? '#715c3f' : '#d8bb81'
        c.beginPath()
        for (let n = 0; n < 6; n++) {
          const t = (n * tau) / 6
          c.lineTo(x + 1.58 * Math.sin(t), z + offset + 2.15 * Math.cos(t))
        }
        c.closePath()
        c.fill()
        c.strokeStyle = '#826f4b'
        c.lineWidth = 0.12
        c.stroke()
      }
    }
  }
}

function terrain(c: Ctx, atlas: Atlas, samples: Point[], view: View, w: number, h: number, scale: number) {
  const { seed } = atlas
  const left = view.x - w / 2 / scale - 6,
    right = view.x + w / 2 / scale + 6
  const top = view.z - h / 2 / scale - 6,
    bottom = view.z + h / 2 / scale + 6
  const x0 = sector(left),
    x1 = sector(right),
    z0 = sector(top),
    z1 = sector(bottom)
  c.scale(scale, scale)
  const land = new Path2D()
  for (const p of samples) {
    const x = p.x - view.x,
      z = p.z - view.z
    land.moveTo(x + revealRadius, z)
    land.arc(x, z, revealRadius, 0, tau)
  }
  c.fillStyle = '#cdc68a'
  c.shadowColor = '#9fe3bc70'
  c.shadowBlur = 18
  c.fill(land)
  c.shadowBlur = 0
  c.clip(land)
  // Paint only sectors that intersect the explored area.
  const patches = new Set<string>()
  for (const p of samples) {
    const a = sector(p.x),
      b = sector(p.z)
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const key = i + ':' + j
        if (i < x0 || i > x1 || j < z0 || j > z1 || patches.has(key)) continue
        patches.add(key)
        c.save()
        c.translate(i * size - view.x, j * size - view.z)
        grove(c, seed, i, j, scale)
        c.restore()
      }
  }
  const paths = new Path2D()
  for (let i = x0; i <= x1; i++) {
    paths.moveTo(i * size + pathX(top) - view.x, top - view.z)
    for (let z = top + 1; z <= bottom; z++) paths.lineTo(i * size + pathX(z) - view.x, z - view.z)
  }
  for (let j = z0; j <= z1; j++) {
    paths.moveTo(left - view.x, j * size + pathZ(left) - view.z)
    for (let x = left + 1; x <= right; x++) paths.lineTo(x - view.x, j * size + pathZ(x) - view.z)
  }
  stroke(c, paths, '#85633396', 1.29)
  stroke(c, paths, '#fce6a2', 0.88)
  for (const p of atlas.places) {
    if (p.x < left || p.x > right || p.z < top || p.z > bottom) continue
    const i = sector(p.x),
      j = sector(p.z)
    if (p.kind === 'village') {
      const v = settlement(seed, i, j)!
      for (const k of [-1, 1]) {
        const hut = cottagePoint(v.side, k)
        const x = i * size + hut.x - view.x,
          y = j * size + hut.z - view.z
        c.fillStyle = '#774326'
        c.fillRect(x - 1.9, y - 2.54, 4.03, 5.42)
        c.fillStyle = '#edb966'
        c.fillRect(x - 1.75, y - 2.39, 3.5, 4.78)
        c.fillStyle = '#c08141'
        c.fillRect(x, y - 2.39, 1.75, 4.78)
        const rafters = new Path2D(
          'M0 -1.36V1.36M0 -1.36 -1.75 -2.39M0 -1.36 1.75 -2.39M0 1.36 -1.75 2.39M0 1.36 1.75 2.39',
        )
        c.save()
        c.translate(x, y)
        stroke(c, rafters, '#88562f', 0.18)
        c.restore()
      }
    } else if (p.kind === 'temple') {
      const x = p.x - view.x,
        y = p.z - view.z + (reverseTemple(j, p.z - j * size) ? 4.9 : -4.9)
      c.lineWidth = 0.15
      c.strokeStyle = '#786249'
      for (let k = 0; k < 4; k++) {
        c.fillStyle = ['#9f8864', '#bfa87a', '#d7c292', '#f6dfac'][k]
        c.fillRect(x - 6.5 + k, y - 3 + k * 0.64, 13 - k * 2, 6 - k * 1.28)
        c.strokeRect(x - 6.5 + k, y - 3 + k * 0.64, 13 - k * 2, 6 - k * 1.28)
      }
    }
  }
  for (let z = riverZ(top); z <= bottom; z += riverPeriod) {
    if (z < top) continue
    const water = new Path2D()
    water.moveTo(left - view.x, z + meander(left) - view.z)
    for (let x = left + 0.5; x <= right; x += 0.5) water.lineTo(x - view.x, z + meander(x) - view.z)
    stroke(c, water, '#e5cb8a', 7.62)
    stroke(c, water, '#326962', 6.93)
    stroke(c, water, '#81d2b4', 6.54)
    stroke(c, water, '#399e99', 5.94)
    stroke(c, water, '#23858a', 4.19)
    for (let i = x0; i <= x1; i++) {
      const r = randomAt(seed, i, z)
      for (let n = 0; n < 24; n++) {
        const X = i * size + (r() - 0.5) * size
        const path = new Path2D()
        const y = z + meander(X) - view.z + (r() - 0.5) * 5
        path.moveTo(X - view.x, y)
        path.lineTo(X - view.x + 1.5 * r() + 0.36, y + 0.08)
        stroke(c, path, '#c1f5d499', 0.11)
      }
      const x = i * size - view.x,
        y = z - view.z
      c.fillStyle = '#72442a'
      c.fillRect(x - 1.4, y - 5, 2.8, 10)
      for (let k = 0; k < 13; k++) {
        c.fillStyle = k % 2 ? '#ebbb73' : '#d89650'
        c.fillRect(x - 1.19, y - 4.91 + k * 0.77, 2.38, 0.66)
      }
      for (const a of [-1, 1])
        for (const b of [-1, 0, 1]) circle(c, x + a * 1.37, y + b * 4.55, 0.27, '#4f3324')
    }
  }
}

function fog(c: Ctx, w: number, h: number) {
  const wash = c.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.7)
  wash.addColorStop(0, '#20413b')
  wash.addColorStop(1, '#071e24')
  c.fillStyle = wash
  c.fillRect(0, 0, w, h)
  c.strokeStyle = '#92b39417'
  c.lineWidth = 1
  c.beginPath()
  for (let n = -90; n < h + 90; n += 10) {
    for (let x = 0; x < w + 5; x += 4) {
      const y =
        n +
        24 * Math.cos(0.022 * x + 0.006 * n) +
        17 * Math.sin(0.027 * n - 0.014 * x) +
        11 * Math.sin(0.042 * x + 0.01 * n)
      if (!x) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
  }
  c.stroke()
  for (let y = 27; y < h; y += 52)
    for (let x = 27; x < w; x += 52) {
      c.fillStyle = '#ffdb8e2c'
      c.fillRect(x - 2, y, 5, 1)
      c.fillRect(x, y - 2, 1, 5)
    }
}

type Box = { x: number; y: number; w: number; h: number }
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
export function drawAtlas(
  canvas: HTMLCanvasElement,
  atlas: Atlas,
  player: Location,
  goals: Objective[],
  tracked: Role | null,
  view: View,
) {
  const c = canvas.getContext('2d')!
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
  }
  const scale = scaleFor(w, h, view.zoom)
  const X = (p: Point) => w / 2 + (p.x - view.x) * scale,
    Y = (p: Point) => h / 2 + (p.z - view.z) * scale
  const visible = (p: Point, m: number) =>
    Math.abs(X(p) - w / 2) < w / 2 + m && Math.abs(Y(p) - h / 2) < h / 2 + m
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  fog(c, w, h)
  c.save()
  c.translate(w / 2, h / 2)
  terrain(
    c,
    atlas,
    atlas.samples.filter((p) => visible(p, revealRadius * scale)),
    view,
    w,
    h,
    scale,
  )
  c.restore()
  const ink = '#102f2b'
  const taken: Box[] = [
    { x: 0, y: 0, w: 77, h: 85 },
    { x: w - 60, y: 0, w: 60, h: 162 },
    { x: 0, y: h - 47, w: 119, h: 47 },
  ]
  const tags: { x: number; y: number; label: string; r: number; color: string }[] = []
  const mark = (p: Point, r: number, label: string, color: string) => {
    const x = X(p),
      y = Y(p)
    taken.push({ x: x - r, y: y - r, w: r * 2, h: r * 2 })
    tags.push({ x, y, r, label, color })
  }
  if (visible(player, 20)) mark(player, 17, 'Tú', '#99ffe3')
  const places = atlas.places.filter((p) => visible(p, 24))
  for (const p of places) {
    const r = Math.min(17, Math.max(8, scale * 2.4))
    const x = X(p),
      y = Y(p)
    const color =
      p.kind === 'village'
        ? '#ffe1a2'
        : p.kind === 'temple'
          ? '#e1beff'
          : p.kind === 'shrine'
            ? '#ade7fa'
            : '#fff4d5'
    circle(c, x, y + 2, r + 1, '#102b2770')
    circle(c, x, y, r, color)
    circle(c, x, y, r - 1.7, ink)
    c.save()
    c.translate(x, y)
    c.scale(r / 16, r / 16)
    c.translate(-12, -12)
    c.fillStyle = color
    c.fill(new Path2D(symbols[p.kind]))
    c.restore()
    if (p.opened) {
      circle(c, x + r * 0.7, y + r * 0.7, 7, '#0a5945')
      c.font = 'bold 11px system-ui'
      c.textAlign = 'center'
      c.fillStyle = '#dbffbf'
      c.fillText('✓', x + r * 0.7, y + r * 0.7 + 4)
    }
    mark(p, r, p.name, color)
  }
  for (const g of goals) {
    if (!visible(g, 20)) continue
    const x = X(g),
      y = Y(g)
    const r = scale < 6 ? 7 : 10
    if (Math.hypot(x - X(player), y - Y(player)) < 19) circle(c, X(player), Y(player), 24, '#ffcb52')
    c.save()
    c.translate(x, y)
    c.rotate(Math.PI / 4)
    c.fillStyle = ink
    c.fillRect(-r, -r, r * 2, r * 2)
    c.fillStyle = g.role === tracked ? '#ffc042' : '#ffdf92'
    c.fillRect(2 - r, 2 - r, 2 * r - 4, 2 * r - 4)
    c.fillStyle = ink
    c.fillRect(-r * 0.27, -r * 0.27, r * 0.54, r * 0.54)
    c.restore()
    mark(g, r + 3, g.name, '#ffda82')
  }
  if (visible(player, 24)) {
    c.save()
    c.translate(X(player), Y(player))
    c.rotate(-player.yaw)
    circle(c, 0, 0, 22, '#004c4580')
    circle(c, 0, 0, 16, '#83ffdc')
    circle(c, 0, 0, 14, '#053c3a')
    c.fillStyle = '#8affdc'
    c.fill(new Path2D('M0 -12 9 9 0 5 -9 9Z'))
    c.restore()
  }
  c.textAlign = 'center'
  c.font = 'bold 12px system-ui'
  for (const { x, y, r, label, color } of tags) {
    const width = c.measureText(label).width + 16
    const space = r + 5
    const rects = [
      [x - width / 2, y + space],
      [x - width / 2, y - space - 22],
      [x + space, y - 11],
      [x - width - space, y - 11],
    ]
    for (const [a, b] of rects) {
      const box = { x: a - 2, y: b - 2, w: width + 4, h: 26 }
      if (
        a < 4 ||
        a + width > w - 4 ||
        b < 4 ||
        b + 22 > h - 4 ||
        taken.some((other) => overlaps(box, other))
      )
        continue
      taken.push(box)
      c.beginPath()
      c.roundRect(a, b, width, 22, 6)
      c.fillStyle = '#082626ef'
      c.fill()
      c.fillStyle = color
      c.fillText(label, a + width / 2, b + 15)
      break
    }
  }
  const units = scale > 13 ? 5 : scale > 6 ? 10 : scale > 3 ? 20 : 50
  c.fillStyle = '#ffefca'
  c.shadowColor = '#001b16'
  c.shadowBlur = 4
  c.fillRect(18, h - 18, units * scale, 2)
  for (const x of [18, 18 + units * scale]) c.fillRect(x, h - 22, 2, 6)
  c.fillText(units + ' m', 18 + (units * scale) / 2, h - 25)
  c.shadowBlur = 0
}
