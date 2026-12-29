import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { hear, type Heard } from './places'
import { release, scenery } from './scenery'
import { height as ground, nearby, paved, spawn, walkable, zones } from './world'

type Options = {
  canvas: HTMLCanvasElement
  signal: AbortSignal
  onNear(id: number): void
  onOpen(id: number): void
  onLock(locked: boolean): void
  // One footfall, on the white stone of the city or on earth.
  onStep(paved: boolean): void
  // The visitor has just walked into a place where E works.
  onArrive(): void
  // What can be heard of the fires and workshops from where the visitor stands.
  onHear(heard: Heard): void
}

// Meters between two footfalls.
const stride = 1.9
const motionKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']

export async function explore({ canvas, signal, onNear, onOpen, onLock, onStep, onArrive, onHear }: Options) {
  const mobile = matchMedia('(pointer: coarse)').matches
  const scene = new T.Scene()
  const renderer = new T.WebGLRenderer({ canvas, antialias: !mobile, alpha: false, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  // Nothing that casts a shadow moves: render the shadow map once.
  renderer.shadowMap.autoUpdate = false

  const camera = new T.PerspectiveCamera(62, 1, 0.09, 170)
  camera.rotation.order = 'YXZ'
  // Soft reflections so metal and glazed pieces shine like the game's props.
  const pmrem = new T.PMREMGenerator(renderer)
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04)
  pmrem.dispose()
  scene.environment = environment.texture
  scene.environmentIntensity = 0.055
  let loaded
  try {
    loaded = await scenery(scene, () => signal.aborted, mobile)
    signal.throwIfAborted()
  } catch (error) {
    release(scene)
    environment.dispose()
    renderer.dispose()
    throw error
  }
  const { obstacles, animate, nursery, audible } = loaded
  renderer.shadowMap.needsUpdate = true
  const keys = new Set<string>()
  // The thumb stick of touch screens, each axis from -1 to 1.
  const stick = { sideways: 0, straight: 0 }
  const controller = new AbortController()
  const options = { signal: controller.signal }
  let width = 1
  let height = 1
  let x: number = spawn.x
  let z: number = spawn.z
  let yaw: number = spawn.yaw
  let pitch = -0.035
  let near = 0
  // Unlike `near`, it is kept while a panel is open, so closing one does not announce the place again.
  let arrived = 0
  let listened = 0
  // Distance since the last footfall. Close to a stride, so the first step is heard at once.
  let walked = 1.5
  // The eyes dip a little at every footfall, unless the system asks for less motion.
  const dip = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.022
  // Where in the stride the eyes are, and how much of the dip is on: it fades in and out.
  let pace = 0
  let sway = 0
  let paused = false
  // The pointer that turns the view. It may be the second finger, while the first one walks.
  let look: number | null = null
  let dragX = 0
  let dragY = 0
  let frame = 0
  let last = performance.now()

  let resolution = 1
  let frameTime = 0
  let frames = 0
  let fastWindows = 0

  function adaptResolution(elapsed: number) {
    if (document.hidden) {
      frameTime = frames = fastWindows = 0
      return
    }
    frameTime += Math.min(elapsed, 250)
    frames++
    if (frameTime < 1000) return
    const average = frameTime / frames
    frameTime = frames = 0
    const previous = resolution
    if (average > 21) {
      resolution = Math.max(0.65, resolution - 0.1)
      fastWindows = 0
    } else if (average < 17.5) {
      if (++fastWindows >= 5) {
        resolution = Math.min(1, resolution + 0.05)
        fastWindows = 0
      }
    } else {
      fastWindows = 0
    }
    if (resolution !== previous) resize()
  }

  document.addEventListener('visibilitychange', () => {
    last = performance.now()
    frameTime = frames = fastWindows = 0
  }, { signal })

  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 0.9025 : 1.5, Math.sqrt(1_800_000 / (width * height))) * resolution)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    if (paused) draw()
  }

  function aim() {
    camera.position.set(x, ground(x, z) + 1.68 - Math.cos((pace / stride) * Math.PI * 2) * dip * sway, z)
    camera.rotation.set(pitch, yaw, 0)
  }

  // Behind a panel the world stands still: it is drawn again only when what it shows has changed.
  function draw() {
    aim()
    renderer.render(scene, camera)
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)

  function clearInput() {
    keys.clear()
    stick.sideways = stick.straight = 0
    look = null
  }

  function interact() {
    if (!paused && near) onOpen(near)
  }

  // Captures the mouse so moving it turns the view. Esc gives the cursor back to the browser.
  function focusCanvas() {
    canvas.focus({ preventScroll: true })
    if (matchMedia('(pointer: coarse)').matches || document.pointerLockElement === canvas) return
    try {
      void canvas.requestPointerLock()?.catch(() => {})
    } catch {
      // Pointer drag remains available when the browser blocks mouse capture.
    }
  }

  window.addEventListener('keydown', (event) => {
    if (paused || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable]')) return
    if (event.code === 'KeyE' && !event.repeat) {
      interact()
      return
    }
    if (motionKeys.includes(event.code)) {
      event.preventDefault()
      keys.add(event.code)
    }
  }, options)
  window.addEventListener('keyup', ({ code }) => keys.delete(code), options)
  window.addEventListener('blur', clearInput, options)

  document.addEventListener('pointerlockchange', () => {
    clearInput()
    onLock(document.pointerLockElement === canvas)
  }, options)
  document.addEventListener('mousemove', (event) => {
    if (paused || document.pointerLockElement !== canvas) return
    yaw -= event.movementX * 0.0022
    pitch = T.MathUtils.clamp(pitch - event.movementY * 0.0022, -1.23, 1.23)
  }, options)
  canvas.addEventListener('pointerdown', (event) => {
    if (paused || look !== null || event.button !== 0) return
    canvas.focus({ preventScroll: true })
    if (document.pointerLockElement === canvas) return
    look = event.pointerId
    dragX = event.clientX
    dragY = event.clientY
    canvas.setPointerCapture(event.pointerId)
    if (event.pointerType === 'mouse') focusCanvas()
  }, options)
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== look || paused || document.pointerLockElement === canvas) return
    yaw -= (event.clientX - dragX) * 0.0045
    pitch = T.MathUtils.clamp(pitch - (event.clientY - dragY) * 0.0045, -1.23, 1.23)
    dragX = event.clientX
    dragY = event.clientY
  }, options)
  canvas.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === look) look = null
  }, options)

  function teleport(id: number) {
    const target = zones.find((zone) => zone.id === id)
    if (!target || nearby(x, z) === id) return
    x = target.arrive.x
    z = target.arrive.z
    yaw = target.arrive.yaw
    pitch = 0.03
    arrived = nearby(x, z)
    if (paused) draw()
  }

  function render(now: number) {
    const elapsed = now - last
    const dt = Math.min(elapsed / 1000, 0.12)
    last = now
    adaptResolution(elapsed)
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)

    function held(code: string, alternate: string) {
      return Number(keys.has(code) || keys.has(alternate))
    }

    const straight = T.MathUtils.clamp(held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') + stick.straight, -1, 1)
    const sideways = T.MathUtils.clamp(held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + stick.sideways, -1, 1)
    let moved = 0
    if (!paused && (straight || sideways)) {
      // Bound each collision test even when several simulation steps fit in one render frame.
      const steps = Math.max(1, Math.ceil(dt * 60))
      const step = dt * 6 / (steps * Math.max(1, Math.hypot(straight, sideways)))
      const fromX = x
      const fromZ = z
      const dx = (sideways * cos - straight * sin) * step
      const dz = (-sideways * sin - straight * cos) * step
      for (let i = 0; i < steps; i++) {
        if (walkable(x + dx, z, obstacles)) x += dx
        if (walkable(x, z + dz, obstacles)) z += dz
      }
      moved = Math.hypot(x - fromX, z - fromZ)
      walked += moved
      if (walked >= stride) {
        walked = 0
        onStep(paved(x, z))
      }
    } else {
      walked = 1.5
    }

    const hit = paused ? 0 : nearby(x, z)
    if (hit !== near) {
      near = hit
      onNear(hit)
    }
    if (!paused && hit !== arrived) {
      arrived = hit
      if (hit) onArrive()
    }
    // Ten times a second is enough for volumes that glide.
    listened += dt
    if (listened >= 0.1) {
      listened = 0
      onHear(hear(x, z, yaw, audible))
    }
    if (moved > 0) pace = walked
    sway = T.MathUtils.damp(sway, moved > 0 ? 1 : 0, 10, dt)
    aim()
    animate(now / 1000)
    renderer.render(scene, camera)
    frame = requestAnimationFrame(render)
  }
  // A first picture at once: a direct visit opens its panel before the first frame.
  animate(last / 1000)
  draw()
  frame = requestAnimationFrame(render)

  function dispose() {
    controller.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    release(scene)
    nursery.dispose()
    environment.dispose()
    renderer.dispose()
  }
  signal.addEventListener('abort', dispose, { once: true })

  return {
    focusCanvas,
    interact,
    teleport,
    steer(sideways: number, straight: number) {
      stick.sideways = sideways
      stick.straight = straight
    },
    pause(value: boolean) {
      if (paused === value) return
      paused = value
      clearInput()
      // Keep the last frame on screen behind the panel instead of rendering it again.
      cancelAnimationFrame(frame)
      if (!paused) {
        frameTime = frames = fastWindows = 0
        last = performance.now()
        frame = requestAnimationFrame(render)
      }
      if (paused && document.pointerLockElement === canvas) document.exitPointerLock()
    },
  }
}
