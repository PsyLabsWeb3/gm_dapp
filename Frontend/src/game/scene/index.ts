import type { Presence } from '../network/presence'
import { createCompanions } from './companions'
import { createLocomotion, runSpeed, walkSpeed } from './locomotion'
import type { Journey, Level, Ledger, Prize, Location } from '../progress/journey'
import { start } from '../progress/journey'
import { questGoal, type Host, type Journal, type Pickup, type Role } from '../progress/quests'
import { nearestVillage } from './generation'
import type { createJungle } from './jungle'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { controls } from '../input'
import { type Bottle, type Progress, type Target, type Torch } from '../progress'
import { buildMap, essential } from './map'
import { floor, playerRadius, walkable } from './terrain'
import { valley } from './valley'

import type { hacienda, FarmEvents } from './hacienda'
import { gate, nearest, compass, type Strike, type Station } from '../farm/navigation'
type Events = FarmEvents & {
  journey: Journey
  party?: Presence
  ledger: () => Ledger
  talk: (host: Host, position: Location) => void
  journal: () => Journal | undefined
  tracked: () => Role | null
  pick: (item: Pickup, position: Location) => void
  treasure: (id: string, xp: Prize) => void
  explore: (point: Location, save?: boolean) => void
  checkpoint: (level: Level, point: Location) => void
  traveling: (busy: boolean) => void
  travelError: () => void
  state: () => Progress
  action: (target: Target) => void
  near: (target: Target | null) => void
  pause: () => void
  loaded: (n: number) => void
  fail: (message: string) => void
  warn: () => void
}
export function disposeAll(objects: T.Object3D[]) {
  const resources = new Set<{ dispose: () => void }>()
  const images = new Set<ImageBitmap>()
  for (const root of objects)
    root.traverse((o) => {
      if (o instanceof T.InstancedMesh) resources.add(o)
      if (o instanceof T.SkinnedMesh) resources.add(o.skeleton)
      if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite)) return
      resources.add(o.geometry)
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        resources.add(m)
        for (const v of Object.values(m)) {
          if (v instanceof T.Texture) {
            resources.add(v)
            if (typeof ImageBitmap !== 'undefined' && v.image instanceof ImageBitmap) images.add(v.image)
          }
        }
      }
    })
  resources.forEach((v) => v.dispose())
  images.forEach((v) => v.close())
}

export function createGame(canvas: HTMLCanvasElement, events: Events) {
  let dead = false,
    paused = false,
    ready = false,
    time = 0,
    until = 0,
    frame = 0
  let farm: ReturnType<typeof hacienda> | undefined
  let farmOwner = ''
  let inside = false,
    guideAt = 0
  let jungle: ReturnType<typeof createJungle> | undefined
  let encounter: ReturnType<NonNullable<typeof jungle>['animate']> | undefined
  let guideVillage = false
  let level: Level = 'temple'
  let traveling = false
  const journey = events.journey
  let target: Target | null = null
  const mobile = matchMedia('(pointer: coarse)').matches
  let quality = mobile ? 0.85 : 1
  const renderer = new T.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const camera = new T.PerspectiveCamera(54, 1, 0.055, 200)
  const scene = new T.Scene()
  const lightOffset = new T.Vector3(-12, 14, -9)
  const assets = new Map<string, T.Group>()
  const light = new T.DirectionalLight(0xffe0ab, 3.1)
  light.position.set(-12, 14, -9)
  light.castShadow = true
  Object.assign(light.shadow.camera, { left: -16, right: 16, bottom: -16, top: 16, near: 0.5, far: 60 })
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.mapSize.setScalar(mobile ? 1024 : 2048)
  light.shadow.normalBias = 0.027
  light.shadow.bias = -0.00035
  const skyLight = new T.HemisphereLight(0xfff5dc, 0x978468, 1.55)
  scene.add(light, light.target, skyLight)
  const fill = new T.DirectionalLight(0xc6ebff, 1.08)
  fill.position.set(3, 6, 8)
  scene.add(fill)
  const resize = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    camera.aspect = w / h
    camera.fov = w < h ? 66 : 54
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, Math.sqrt(2000000 / (w * h))) * quality)
    renderer.setSize(w, h, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const input = controls(
    canvas,
    () => act(),
    () => events.pause(),
    strike,
  )
  const loader = new GLTFLoader()
  let clips: T.AnimationClip[] = []
  async function load(key: string) {
    const gltf = await loader.loadAsync('/game/kukulcan/' + key + '.glb')
    if (dead) {
      disposeAll([gltf.scene])
      throw new Error('Scene closed')
    }
    const root = gltf.scene
    if (key === 'kukulcan') clips = gltf.animations
    root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      o.castShadow = !['piso', 'plataforma', 'temple', 'pared'].includes(key)
      o.receiveShadow = true
      for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
        if (material instanceof T.MeshPhysicalMaterial && material.transmission > 0) {
          material.transmission = 0
          material.transparent = true
          material.opacity = 0.48
          material.color.set(0x67cda9)
        }
        if (material instanceof T.MeshStandardMaterial) {
          material.metalness = Math.min(0.28, material.metalness)
          material.roughness = Math.max(0.4, material.roughness)
        }
      }
    })
    assets.set(key, root)
    return root
  }
  let companions: ReturnType<typeof createCompanions> | undefined
  let motion: ReturnType<typeof createLocomotion> | undefined
  let map: ReturnType<typeof buildMap> | undefined
  const player = new T.Group()
  function reset() {
    player.position.set(0, 0, 8.9)
    player.rotation.y = Math.PI
    motion?.reset(player.rotation.y)
    input.yaw = 0
    input.pitch = 0.174
    input.zoom = 1
    input.reset()
    until = 0
    target = null
    events.near(null)
  }
  reset()
  function strike(key: Strike) {
    if (!ready || paused || traveling || !inside || !farm?.battle.active) return false
    farm.battle.strike(key, input.yaw)
    return true
  }
  function act() {
    if (inside) {
      if (!paused && !traveling) farm?.act()
      return
    }
    if (target === 'parcela' && !paused && !traveling) {
      events.panel('land')
      return
    }
    if (paused || traveling || !ready || !target || until > time) return
    if (target === 'portal') {
      if (journey.portal) void travel()
      return
    }
    if (encounter?.pickup && target === encounter.pickup.kind && activeForest()) {
      const item = encounter.pickup
      const loc = activeForest()!.location(playerPos, input.yaw)
      player.rotation.y = Math.atan2(item.x - loc.x, item.z - loc.z)
      until = time + 0.6
      motion?.interact()
      events.pick(item, loc)
      return
    }
    if (target === 'habitante' && encounter?.speaker) {
      const { role, head, icon } = encounter.speaker
      const world = activeForest()
      if (!world) return
      // Frame the speaker for the paused dialogue. The next gameplay frame
      // restores the follow camera and the player's original orientation.
      const focus = head.getWorldPosition(new T.Vector3())
      const towardPlayer = playerPos.clone().sub(focus).setY(0).normalize()
      const distance = Math.min(2.05, Math.hypot(playerPos.x - focus.x, playerPos.z - focus.z) + 0.42)
      camera.position.copy(focus).addScaledVector(towardPlayer, distance)
      camera.position.y += 0.08
      focus.y -= distance * (camera.aspect < 1 ? 0.34 : 0.14)
      camera.lookAt(focus)
      player.visible = icon.visible = false
      renderer.render(world.scene, camera)
      events.talk(
        { role, i: encounter.speaker.i, j: encounter.speaker.j },
        world.location(playerPos, input.yaw),
      )
      return
    }
    const treasure = encounter?.treasure
    if (target === 'tesoro' && treasure) {
      const { id, xp, point } = treasure
      player.rotation.y = Math.atan2(point.x - player.position.x, point.z - player.position.z)
      until = time + 0.77
      motion?.interact()
      events.treasure(id, xp)
      target = null
      events.near(null)
      return
    }
    const point = map?.points.get(target)
    if (point && point.distanceTo(player.position) > 0.15) {
      player.rotation.y = Math.atan2(point.x - player.position.x, point.z - player.position.z)
    }
    until = time + 0.77
    motion?.interact()
    events.action(target)
    map?.update(events.state(), journey.portal)
  }
  const playerPos = player.position
  const center = new T.Vector3(),
    hit = new T.Vector3(),
    dir = new T.Vector3()
  const ray = new T.Ray()
  const clamp = T.MathUtils.clamp
  function activeForest() {
    return !inside && level === 'jungle' ? jungle : undefined
  }
  function height(x: number, z: number) {
    return inside ? 0 : (activeForest()?.height(x, z) ?? floor(x, z))
  }
  function openAt(x: number, z: number, forest: ReturnType<typeof createJungle> | undefined) {
    if (forest && !forest.passable(x, z)) return false
    if (!forest && (Math.abs(x) > 11.65 || z > 11.72 || z < -11.02 || !walkable(x, z))) return false
    const y = forest ? forest.height(x, z) : floor(x, z)
    for (const box of forest?.obstacles ?? map!.obstacles) {
      if (y >= box.max.y || y + 1.85 < box.min.y) continue
      const dx = x - clamp(x, box.min.x, box.max.x),
        dz = z - clamp(z, box.min.z, box.max.z)
      if (dx * dx + dz * dz < playerRadius * playerRadius) return false
    }
    return true
  }
  function move(x: number, z: number) {
    if (inside) return farm?.move(x, z)
    if (openAt(x, z, activeForest())) playerPos.set(x, height(x, z), z)
  }
  let savedAt = 0
  function checkpoint() {
    if (!ready || traveling) return
    if (inside) {
      if (farmOwner === events.account()) farm?.savePosition()
      savedAt = time
      return
    }
    const point = activeForest()?.location(playerPos, input.yaw) ?? {
      x: playerPos.x,
      z: playerPos.z,
      yaw: input.yaw,
    }
    if (level === 'jungle') events.explore(point, true)
    const prior = journey[level]
    if (level !== journey.level || point.x !== prior.x || point.z !== prior.z || point.yaw !== prior.yaw)
      events.checkpoint(level, point)
    savedAt = time
  }
  window.addEventListener('pagehide', checkpoint)

  function arrive(destination: Level, point: Location) {
    const forest = destination === 'jungle' ? jungle : undefined
    const origin = forest ? forest.prepare(point) : point
    let { x, z } = origin
    if (!openAt(x, z, forest)) {
      let found = false
      for (let step = 1; step <= 20 && !found; step++)
        for (let n = 0; n < 16; n++) {
          x = origin.x + 0.5 * step * Math.sin((n * Math.PI) / 8)
          z = origin.z + 0.5 * step * Math.cos((n * Math.PI) / 8)
          if (openAt(x, z, forest)) {
            found = true
            break
          }
        }
      if (!found) {
        if (forest) throw new Error('No safe landing')
        x = start.x
        z = start.z
      }
    }
    reset()
    if (!forest) companions?.clear()
    level = destination
    camera.far = forest?.far ?? 200
    camera.updateProjectionMatrix()
    const world = forest?.scene ?? scene
    world.add(player, light, light.target, skyLight, fill)
    light.position.copy(lightOffset)
    light.target.position.set(0, 0, 0)
    playerPos.set(x, height(x, z), z)
    input.yaw = point.yaw
    player.rotation.y = Math.PI + point.yaw
    cameraDistance = 4.7
    motion?.reset(player.rotation.y)
  }
  async function loadForest() {
    if (!jungle) {
      const { createJungle } = await import('./jungle')
      if (dead) return
      jungle = createJungle(assets, journey.seed, mobile)
    }
    arrive('jungle', journey.jungle)
  }
  function leaveFarm() {
    if (!inside) return
    checkpoint()
    inside = false
    farm?.reset()
    events.inside(false)
    arrive('jungle', journey.jungle)
    guideAt = 0
  }
  async function enterFarm() {
    const owner = events.account()
    const deed = events.farm()?.acquired
    if (traveling || !ready || inside || level !== 'jungle' || !deed) return
    checkpoint()
    traveling = true
    events.traveling(true)
    try {
      const { hacienda } = await import('./hacienda')
      if (dead || events.account() !== owner || events.farm()?.acquired !== deed) return
      farm ??= hacienda(assets, mobile, player, motion!, input, events)
      reset()
      farm.reset()
      farmOwner = owner
      farm.resume()
      farm.world.scene.add(player, light, light.target, skyLight, fill)
      camera.far = 95
      camera.updateProjectionMatrix()
      companions?.clear()
      inside = true
      events.inside(true)
      events.panel('welcome')
    } catch {
      if (!dead) {
        inside = false
        arrive('jungle', journey.jungle)
        events.notice('No se pudo cargar la parcela. Inténtalo de nuevo desde la selva.')
      }
    } finally {
      traveling = false
      if (!dead) events.traveling(false)
    }
  }
  async function travel() {
    if (inside) {
      leaveFarm()
      return
    }
    if (traveling || !ready) return
    checkpoint()
    input.reset()
    traveling = true
    events.traveling(true)
    try {
      if (level === 'temple') await loadForest()
      else arrive('temple', journey.temple)
    } catch {
      if (!dead) events.travelError()
    } finally {
      traveling = false
      if (!dead) {
        checkpoint()
        events.traveling(false)
        last = performance.now()
      }
    }
  }
  let last = 0,
    cameraDistance = 5.4
  function tick(now: number) {
    if (dead || paused || !map) return
    const dt = last ? Math.min(0.18, (now - last) / 1000) : 0
    last = now
    time += dt
    const { x, y, run } = input.motion()
    const angle = input.yaw
    const oldX = playerPos.x,
      oldZ = playerPos.z
    if (!traveling && time >= until) {
      const m = Math.hypot(x, y)
      if (m > 0.1) {
        const dx = x * Math.cos(angle) - y * Math.sin(angle)
        const dz = -x * Math.sin(angle) - y * Math.cos(angle)
        const speed = ((run ? runSpeed : walkSpeed) * dt) / Math.max(1, m)
        const steps = Math.max(1, Math.ceil(dt / 0.04))
        for (let i = 0; i < steps; i++) {
          move(playerPos.x + (dx * speed) / steps, playerPos.z)
          move(playerPos.x, playerPos.z + (dz * speed) / steps)
        }
      }
    }
    // Read actual motion after collision resolution, before the jungle recenters.
    const movedX = playerPos.x - oldX,
      movedZ = playerPos.z - oldZ
    const traveled = Math.hypot(movedX, movedZ)
    if (traveled > 1e-6) {
      const delta = Math.atan2(movedX, movedZ) - player.rotation.y
      player.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-16 * dt))
    }
    motion?.update(dt, traveled, playerPos, player.rotation.y, height)
    const state = events.state()
    const forest = activeForest()
    if (forest) {
      encounter = forest.animate(time, playerPos, events.ledger(), dt, events.journal())
      if (companions && events.party)
        companions.update(forest, events.party.read().others, forest.location(playerPos, angle), playerPos, dt)
      light.target.position.copy(playerPos)
      light.position.copy(playerPos).add(lightOffset)
      if (time >= guideAt) {
        const location = forest.location(playerPos, angle)
        events.explore(location)
        const role = events.tracked()
        const mission = role && events.journal()?.[role]
        const goal = guideVillage
          ? nearestVillage(journey.seed, location.x, location.z)
          : role && mission && !mission.done
            ? questGoal(journey.seed, role, mission, location)
            : null
        const point = goal ?? nearest(location, journey.seed, events.ledger())
        events.marker(point ? { ...compass(location, point), goal: goal?.goal ?? 'Cofre raro' } : null)
        guideAt = time + 0.22
      }
    } else if (inside && farm) {
      farm.animate(time, dt)
      light.target.position.set(0, 0, 0)
      light.position.copy(lightOffset)
    } else map.animate(time, playerPos, state, dt)
    if (time - savedAt > 1.2) checkpoint()
    let closest: Target | null = null,
      distance = 2.25
    if (forest) {
      const loc = forest.location(playerPos, angle)
      closest =
        encounter?.pickup?.kind ??
        (encounter?.speaker
          ? 'habitante'
          : encounter?.treasure
            ? 'tesoro'
            : Math.hypot(loc.x - gate.x, loc.z - gate.z) < 2.35
              ? 'parcela'
              : null)
    } else if (!inside)
      for (const [id, v] of map.points) {
        if (state.lit.includes(id as Torch) || state.found.includes(id as Bottle)) continue
        const d = playerPos.distanceTo(v)
        if (d < distance && Math.abs(v.y - playerPos.y) < 0.85) {
          closest = id
          distance = d
        }
      }
    if (target !== closest) {
      target = closest
      events.near(target)
    }
    center.copy(playerPos)
    center.y += 1.44
    if (inside && farm?.battle.active) {
      const foe = farm.battle.enemy.position
      const facing = Math.atan2(playerPos.x - foe.x, playerPos.z - foe.z)
      // Frame the duel obliquely so the player cannot hide the attack tell.
      const delta = facing + (camera.aspect < 1 ? 0.55 : 0.93) - input.yaw
      input.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-6 * dt))
      center.lerp(foe, Math.min(0.46, 1.45 / Math.max(1, foe.distanceTo(playerPos))))
      center.y = 1.06
    }
    const pitch = inside && farm?.battle.active ? clamp(input.pitch, 0.5, 0.92) : input.pitch
    dir.set(Math.sin(input.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(input.yaw) * Math.cos(pitch))
    ray.set(center, dir)
    let length = (camera.aspect < 1 ? 5.3 : 4.7) * input.zoom
    if (inside && farm?.battle.active) length = camera.aspect < 1 ? 6.9 : 6.1
    const edgeX = (Math.sign(dir.x) * 13.6 - center.x) / dir.x
    const edgeZ = (Math.sign(dir.z) * 13.7 - center.z) / dir.z
    if (!forest && dir.x) length = Math.min(length, edgeX)
    if (!forest && dir.z) length = Math.min(length, edgeZ)
    for (const box of inside && farm ? farm.world.obstacles : (forest?.obstacles ?? map.obstacles)) {
      if (ray.intersectBox(box, hit)) length = Math.min(length, Math.max(0.68, center.distanceTo(hit) - 0.23))
    }
    cameraDistance = Math.min(length, T.MathUtils.damp(cameraDistance, length, 7, dt))
    camera.position.copy(center).addScaledVector(dir, cameraDistance)
    camera.position.y = Math.max(height(camera.position.x, camera.position.z) + 0.32, camera.position.y)
    camera.lookAt(center)
    player.visible = cameraDistance > 1.08
    motes.rotation.y = time * 0.017
    motes.position.y = 0.18 * Math.sin(time * 0.65)
    if (!forest && !inside) map.camera(camera.position, playerPos)
    renderer.render(inside && farm ? farm.world.scene : (forest?.scene ?? scene), camera)
    if (!ready) {
      ready = true
      events.loaded(100)
    }
    if (!paused) frame = requestAnimationFrame(tick)
  }
  const motes = valley(scene)
  let loaded = 0
  Promise.all(
    essential.map(async (key) => {
      await load(key)
      events.loaded(Math.floor((95 * ++loaded) / essential.length))
    }),
  )
    .then(async () => {
      if (dead) return
      map = buildMap(scene, assets, load, () => {
        if (!dead) events.warn()
      })
      map.update(events.state(), journey.portal)
      const model = assets.get('kukulcan')!
      if (events.party) companions = createCompanions(model, clips)
      player.add(model)
      scene.add(player)
      motion = createLocomotion(model, clips)
      if (journey.level === 'jungle') {
        try {
          await loadForest()
        } catch {
          if (dead) return
          arrive('temple', journey.temple)
          events.checkpoint('temple', { x: playerPos.x, z: playerPos.z, yaw: input.yaw })
          events.travelError()
        }
      } else arrive('temple', journey.temple)
      if (dead) return
      if (!paused) tick(performance.now())
      else {
        ready = true
        events.loaded(100)
      }
    })
    .catch(() => {
      if (!dead) events.fail('No se pudo cargar el nivel. Revisa tu conexión y vuelve a intentarlo.')
    })
  function lost(e: Event) {
    e.preventDefault()
    events.fail('El navegador interrumpió la escena 3D. Vuelve a cargarla.')
  }
  canvas.addEventListener('webglcontextlost', lost)
  return {
    input,
    act,
    guideVillage(value: boolean) {
      guideVillage = value
      guideAt = 0
    },
    inFarm: () => inside,
    travel,
    enterFarm,
    leaveFarm,
    strike,
    visit(s: Station) {
      if (inside) farm?.visit(s)
    },
    fight() {
      if (inside) farm?.begin()
    },
    checkpoint,
    avatarPosition: () => activeForest()?.location(playerPos, player.rotation.y),
    junglePosition: () => activeForest()?.location(playerPos, input.yaw),
    restart() {
      reset()
      map?.update(events.state(), journey.portal)
    },
    quality(value: number) {
      quality = value
      resize()
    },
    pause(value: boolean) {
      if (paused === value) return
      if (value) checkpoint()
      paused = value
      input.reset()
      cancelAnimationFrame(frame)
      if (!paused && map && ready) {
        last = performance.now()
        frame = requestAnimationFrame(tick)
      }
    },
    dispose() {
      checkpoint()
      dead = true
      window.removeEventListener('pagehide', checkpoint)
      companions?.dispose()
      jungle?.dispose()
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', lost)
      observer.disconnect()
      input.dispose()
      motion?.dispose()
      light.shadow.dispose()
      disposeAll([scene, ...(farm ? [farm.world.scene] : []), ...assets.values()])
      renderer.dispose()
    },
  }
}
