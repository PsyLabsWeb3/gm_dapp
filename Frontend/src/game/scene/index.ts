import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { controls } from '../input'
import { type Bottle, type Progress, type Target, type Torch } from '../progress'
import { buildMap, essential } from './map'
import { floor, playerRadius, walkable } from './terrain'
import { valley } from './valley'

type Events = {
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
      if (!(o instanceof T.Mesh || o instanceof T.Points)) return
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
  const assets = new Map<string, T.Group>()
  const light = new T.DirectionalLight(0xffe0ab, 3.1)
  light.position.set(-12, 14, -9)
  light.castShadow = true
  Object.assign(light.shadow.camera, { left: -16, right: 16, bottom: -16, top: 16, near: 0.5, far: 60 })
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.mapSize.setScalar(mobile ? 1024 : 2048)
  light.shadow.normalBias = 0.027
  light.shadow.bias = -0.00035
  scene.add(light, new T.HemisphereLight(0xfff5dc, 0x978468, 1.55))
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
  let mixer: T.AnimationMixer | undefined
  let map: ReturnType<typeof buildMap> | undefined
  let current: T.AnimationAction | undefined
  const actions = new Map<string, T.AnimationAction>()
  function play(id: string) {
    const next = actions.get(id)
    if (!next || current === next) return
    current?.fadeOut(0.14)
    next.reset().fadeIn(0.14).play()
    current = next
  }
  const player = new T.Group()
  function reset() {
    player.position.set(0, 0, 8.9)
    player.rotation.y = Math.PI
    input.yaw = 0
    input.pitch = 0.174
    input.zoom = 1
    input.reset()
    until = 0
    target = null
    events.near(null)
  }
  reset()
  function act() {
    if (paused || !ready || !target || until > time) return
    const point = map?.points.get(target)
    if (point && point.distanceTo(player.position) > 0.15) {
      player.rotation.y = Math.atan2(point.x - player.position.x, point.z - player.position.z)
    }
    until = time + 0.77
    play('Interact')
    events.action(target)
    map?.update(events.state())
  }
  const playerPos = player.position
  const center = new T.Vector3(),
    hit = new T.Vector3(),
    dir = new T.Vector3()
  const ray = new T.Ray()
  const clamp = T.MathUtils.clamp
  function move(x: number, z: number) {
    if (Math.abs(x) > 11.65 || z > 11.72 || z < -11.02 || !map) return
    if (!walkable(x, z)) return
    const y = floor(x, z)
    for (const box of map.obstacles) {
      if (y >= box.max.y || y + 1.85 < box.min.y) continue
      const dx = x - clamp(x, box.min.x, box.max.x),
        dz = z - clamp(z, box.min.z, box.max.z)
      if (dx * dx + dz * dz < playerRadius * playerRadius) return
    }
    playerPos.set(x, y, z)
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
    if (time >= until) {
      const m = Math.hypot(x, y)
      if (m > 0.1) {
        const dx = x * Math.cos(angle) - y * Math.sin(angle)
        const dz = -x * Math.sin(angle) - y * Math.cos(angle)
        const speed = ((run ? 5.4 : 3.05) * dt) / Math.max(1, m)
        const delta = Math.atan2(dx, dz) - player.rotation.y
        player.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-16 * dt))
        const steps = Math.max(1, Math.ceil(dt / 0.04))
        for (let i = 0; i < steps; i++) {
          move(playerPos.x + (dx * speed) / steps, playerPos.z)
          move(playerPos.x, playerPos.z + (dz * speed) / steps)
        }
        play(run ? 'Run' : 'Walk')
      } else play('Idle')
    }
    mixer?.update(dt)
    const state = events.state()
    map.animate(time, playerPos, state, dt)
    let closest: Target | null = null,
      distance = 2.25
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
    dir.set(
      Math.sin(angle) * Math.cos(input.pitch),
      Math.sin(input.pitch),
      Math.cos(angle) * Math.cos(input.pitch),
    )
    ray.set(center, dir)
    let length = (camera.aspect < 1 ? 5.3 : 4.7) * input.zoom
    const edgeX = (Math.sign(dir.x) * 13.6 - center.x) / dir.x
    const edgeZ = (Math.sign(dir.z) * 13.7 - center.z) / dir.z
    if (dir.x) length = Math.min(length, edgeX)
    if (dir.z) length = Math.min(length, edgeZ)
    for (const box of map.obstacles) {
      if (ray.intersectBox(box, hit))
        length = Math.min(length, Math.max(0.68, center.distanceTo(hit) - 0.23))
    }
    cameraDistance = Math.min(length, T.MathUtils.damp(cameraDistance, length, 7, dt))
    camera.position.copy(center).addScaledVector(dir, cameraDistance)
    camera.position.y = Math.max(floor(camera.position.x, camera.position.z) + 0.32, camera.position.y)
    camera.lookAt(center)
    player.visible = cameraDistance > 1.08
    motes.rotation.y = time * 0.017
    motes.position.y = 0.18 * Math.sin(time * 0.65)
    renderer.render(scene, camera)
    if (!ready) {
      ready = true
      events.loaded(100)
    }
    frame = requestAnimationFrame(tick)
  }
  const motes = valley(scene)
  let loaded = 0
  Promise.all(
    essential.map(async (key) => {
      await load(key)
      events.loaded(Math.floor((95 * ++loaded) / essential.length))
    }),
  )
    .then(() => {
      if (dead) return
      map = buildMap(scene, assets, load, () => {
        if (!dead) events.warn()
      })
      map.update(events.state())
      const model = assets.get('kukulcan')!
      player.add(model)
      scene.add(player)
      mixer = new T.AnimationMixer(model)
      for (const clip of clips) actions.set(clip.name, mixer.clipAction(clip))
      play('Idle')
      if (!paused) tick(performance.now())
      else {
        ready = true
        events.loaded(100)
      }
    })
    .catch(() => {
      if (!dead) events.fail('No se pudo cargar el templo. Revisa tu conexión y vuelve a intentarlo.')
    })
  function lost(e: Event) {
    e.preventDefault()
    events.fail('El navegador interrumpió la escena 3D. Vuelve a cargarla.')
  }
  canvas.addEventListener('webglcontextlost', lost)
  return {
    input,
    act,
    restart() {
      reset()
      map?.update(events.state())
    },
    quality(value: number) {
      quality = value
      resize()
    },
    pause(value: boolean) {
      if (paused === value) return
      paused = value
      input.reset()
      cancelAnimationFrame(frame)
      if (!paused && map) {
        last = performance.now()
        frame = requestAnimationFrame(tick)
      }
    },
    dispose() {
      dead = true
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', lost)
      observer.disconnect()
      input.dispose()
      mixer?.stopAllAction()
      light.shadow.dispose()
      disposeAll([scene, ...assets.values()])
      renderer.dispose()
    },
  }
}
