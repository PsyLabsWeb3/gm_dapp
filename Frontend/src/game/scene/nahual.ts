import * as T from 'three'
import type { Duel, Strike } from '../farm/navigation'
import type { createLocomotion } from './locomotion'

function jaguar() {
  const animal = new T.Group(),
    torso = new T.Group(),
    tail = new T.Group()
  animal.add(torso)
  torso.add(tail)
  const stone = new T.MeshStandardMaterial({ color: 0x252340, flatShading: true })
  const gold = new T.MeshStandardMaterial({ color: 0xe79137, flatShading: true })
  const light = new T.MeshBasicMaterial({ color: 0x5affda, toneMapped: false })
  const geo = new T.DodecahedronGeometry(1)
  function part(
    parent: T.Object3D,
    material: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const mesh = new T.Mesh(geo, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }
  part(torso, stone, 0, 1, 0, 0.63, 0.65, 1.24)
  const head = new T.Group()
  head.position.set(0, 1.35, 0.88)
  torso.add(head)
  part(head, stone, 0, 0, 0, 0.65, 0.61, 0.58)
  part(head, gold, 0, -0.2, 0.45, 0.39, 0.23, 0.29)
  part(head, stone, 0, -0.1, 0.66, 0.15, 0.1, 0.11)
  const legs = []
  for (const s of [-1, 1]) {
    part(head, gold, s * 0.41, 0.44, 0, 0.21, 0.25, 0.16)
    part(head, stone, s * 0.41, 0.44, 0.11, 0.13, 0.15, 0.1)
    part(head, light, s * 0.25, 0.06, 0.49, 0.145, 0.062, 0.061).rotation.z = s * 0.33
    part(head, gold, s * 0.32, 0.19, 0.43, 0.27, 0.048, 0.1).rotation.z = s * 0.38
    part(head, light, s * 0.21, -0.39, 0.58, 0.06, 0.16, 0.06)
    for (let i = 0; i < 5; i++)
      part(torso, i % 2 ? gold : light, s * 0.57, 1.24 + 0.09 * (i % 2), 0.45 - i * 0.24, 0.055, 0.088, 0.1)
    for (const z of [-0.67, 0.67]) {
      const leg = new T.Group()
      leg.position.set(s * 0.4, 0.91, z)
      animal.add(leg)
      legs.push(leg)
      part(leg, stone, 0, -0.21, 0, 0.27, 0.52, 0.31)
      part(leg, gold, 0, -0.58, 0, 0.21, 0.09, 0.24)
      part(leg, stone, 0, -0.76, 0.07, 0.24, 0.18, 0.34)
    }
  }
  for (let i = 0; i < 5; i++)
    part(torso, i % 2 ? light : gold, 0, 1.68 - i * 0.065, 0.43 - i * 0.28, 0.085, 0.38, 0.15).rotation.x =
      -0.54
  tail.position.set(0, 1, -0.87)
  for (let i = 0; i < 8; i++)
    part(
      tail,
      i === 7 ? light : i % 3 === 2 ? gold : stone,
      0,
      0.07 * i + 0.22 * Math.cos(i * 0.72) - 0.17,
      -i * 0.19,
      0.108,
      0.12,
      0.19,
    )
  return { animal, legs, torso, tail, head }
}
export function encounter(
  scene: T.Scene,
  player: T.Group,
  motion: ReturnType<typeof createLocomotion>,
  end: (won: boolean) => void,
  show: (d: Duel | null) => void,
) {
  const arm = player.getObjectByName('upperR'),
    elbow = player.getObjectByName('lowerR'),
    chest = player.getObjectByName('chest')
  const cat = jaguar(),
    enemy = cat.animal,
    p = player.position
  const ring = (radius: number, color: number, thickness: number) => {
    const mesh = new T.Mesh(
      new T.RingGeometry(radius - thickness, radius, 64),
      new T.MeshBasicMaterial({
        color,
        side: T.DoubleSide,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
    )
    mesh.rotation.x = -Math.PI / 2
    scene.add(mesh)
    return mesh
  }
  const danger = ring(1.95, 0xff512c, 0.16),
    blast = ring(1, 0x60ffe1, 0.07),
    slash = ring(1, 0xffda7f, 0.11)
  const shades = [-1, 1].map(() => {
    const spirit = enemy.clone()
    const material = new T.MeshBasicMaterial({
      color: 0x642c8a,
      transparent: true,
      opacity: 0.37,
      depthWrite: false,
    })
    spirit.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.material = material
        o.castShadow = false
      }
    })
    spirit.scale.setScalar(0.62)
    scene.add(spirit)
    return spirit
  })
  scene.add(enemy)
  let fighting = false,
    hp = 100,
    foe = 100,
    wind = 0,
    dodge = 0,
    attack = 0,
    phase = false,
    flash = 0,
    next = 0,
    raid = false
  let mode: 'approach' | 'warn' | 'dash' | 'rest' = 'approach',
    timer = 0,
    elapsed = 0
  const target = new T.Vector3(),
    slide = new T.Vector3(),
    direction = new T.Vector3()
  function reset() {
    fighting = false
    for (const o of [enemy, danger, blast, slash, ...shades]) o.visible = false
    player.rotation.x = player.rotation.z = 0
    show(null)
  }
  function start(defense: boolean) {
    reset()
    raid = defense
    hp = foe = 100
    wind = dodge = attack = timer = elapsed = flash = next = 0
    phase = false
    mode = 'approach'
    enemy.position.set(0, 0, -3.6)
    enemy.visible = fighting = true
  }
  function strike(key: Strike, yaw: number) {
    if (!fighting) return
    const d = p.distanceTo(enemy.position)
    if (key === 'dodge' && dodge <= 0) {
      dodge = 1.65
      slide.set(Math.cos(yaw), 0, -Math.sin(yaw))
      if (p.dot(slide) > 0) slide.negate()
    } else if (key === 'wind' && wind <= 0) {
      wind = 5
      blast.position.copy(p)
      blast.position.y = 0.2
      if (d < 8) foe -= 18
      shades.forEach((o) => (o.visible = false))
      motion.interact()
    } else if (key === 'attack' && attack <= 0) {
      attack = 0.59
      player.rotation.y = Math.atan2(enemy.position.x - p.x, enemy.position.z - p.z)
      if (d < 3.4) foe -= mode === 'rest' ? 16 : 10
      motion.interact()
    }
    next = 0
  }
  function tick(dt: number, move: (x: number, z: number) => void) {
    if (!fighting) return
    const e = enemy.position
    elapsed += dt
    wind -= dt
    attack -= dt
    dodge -= dt
    timer -= dt
    flash -= dt
    next -= dt
    if (dodge > 1.33) move(p.x + slide.x * dt * 8, p.z + slide.z * dt * 8)
    player.rotation.z = dodge > 1.33 ? Math.sin((1.65 - dodge) * 9.82) * 0.63 : 0
    player.rotation.x = flash > 0 ? -0.2 : attack > 0.23 ? 0.16 : 0
    if (!phase && foe <= 50) {
      phase = true
      shades.forEach((o, i) => {
        o.visible = true
        o.position.copy(e)
        o.position.x += i ? 2 : -2
      })
    }
    function hurt(n: number) {
      if (dodge > 1.15 || flash > 0) return
      hp -= n
      flash = 0.43
      next = 0
    }
    for (const o of shades)
      if (o.visible) {
        o.lookAt(p)
        o.position.addScaledVector(direction.subVectors(p, o.position).normalize(), dt * 1.42)
        if (o.position.distanceTo(p) < 1) {
          hurt(12)
          o.visible = false
        }
      }
    const d = e.distanceTo(p)
    if (mode === 'approach') {
      enemy.lookAt(p)
      if (d > 2.7) e.addScaledVector(direction.subVectors(p, e).normalize(), dt * (phase ? 3.75 : 2.9))
      else {
        mode = 'warn'
        timer = phase ? 0.79 : 1.13
        target.copy(p)
        danger.position.copy(target)
        danger.position.y = 0.051
      }
    } else if (mode === 'warn' && timer <= 0) {
      mode = 'dash'
      timer = 0.2
    } else if (mode === 'dash') {
      e.lerp(target, Math.min(1, dt / Math.max(dt, timer + dt)))
      if (timer <= 0) {
        if (target.distanceTo(p) < 1.95) hurt(raid ? 26 : 20)
        mode = 'rest'
        timer = 1.1
      }
    } else if (mode === 'rest' && timer <= 0) mode = 'approach'
    // Keep both silhouettes readable at close range.
    if (e.distanceTo(p) < 1.57) {
      direction.subVectors(e, p)
      if (direction.lengthSq() < 0.001) direction.set(0, 0, -1)
      e.copy(p).addScaledVector(direction.normalize(), 1.57)
    }
    cat.torso.position.y = mode === 'warn' ? -0.2 : 0.048 * Math.sin(elapsed * 6)
    cat.head.rotation.x = mode === 'warn' ? -0.28 : 0.07 * Math.cos(elapsed * 4)
    cat.legs.forEach(
      (leg, i) =>
        (leg.rotation.x =
          mode === 'approach' ? Math.sin(elapsed * 9) * (i === 1 || i === 2 ? 1 : -1) * 0.51 : 0),
    )
    cat.tail.rotation.y = Math.sin(elapsed * 3.4) * 0.62
    danger.visible = mode === 'warn' || mode === 'dash'
    danger.material.opacity = 0.63 + 0.35 * Math.sin(elapsed * 21)
    blast.visible = wind > 4.44
    blast.scale.setScalar(0.5 + (5 - wind) * 13)
    // Locomotion restores the pose each frame. Overlay a short wind-up and follow-through.
    if (attack > 0) {
      const u = 1 - attack / 0.59,
        amplitude = Math.sin(u * Math.PI)
      chest?.rotateY(amplitude * (0.52 - 1.38 * u))
      arm?.rotateX(-amplitude * 0.84)
      elbow?.rotateX(-amplitude * 0.49)
    }
    slash.visible = attack > 0.26
    slash.position.copy(p)
    slash.position.y = 0.95
    slash.rotation.y = attack * 0.6
    slash.scale.setScalar(0.7 + (0.59 - attack) * 6)
    if (hp <= 0 || foe <= 0) {
      reset()
      end(foe <= 0)
      return
    }
    if (next <= 0) {
      show({
        hp,
        foe,
        wind: Math.max(0, wind),
        attack: Math.max(0, attack),
        dodge: Math.max(0, dodge),
        message:
          flash > 0
            ? '¡Golpe recibido!'
            : mode === 'warn'
              ? '¡Esquiva el círculo rojo!'
              : shades.some((o) => o.visible)
                ? 'Disipa las sombras con Viento'
                : d > 3.4
                  ? 'Acércate o usa Viento'
                  : mode === 'rest'
                    ? '¡Ataca ahora!'
                    : 'Golpea al nahual',
      })
      next = 0.09
    }
  }
  reset()
  return {
    start,
    reset,
    tick,
    strike,
    get active() {
      return fighting
    },
    enemy,
  }
}
