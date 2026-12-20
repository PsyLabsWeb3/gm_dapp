import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { disposeAll } from '../../game/scene'
import type { Bottle } from '../../game/progress'

export function bottleView(canvas: HTMLCanvasElement, id: Bottle, ready: () => void, failed: () => void) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20)
  camera.position.z = 5
  const root = new T.Group()
  const light = new T.DirectionalLight(0xfff5de, 1.55)
  light.position.set(2, 3, 4)
  scene.add(root, light)
  const ac = new AbortController()
  const { signal } = ac
  let environment: T.WebGLRenderTarget | undefined
  let frame = 0
  function draw() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        renderer.render(scene, camera)
      })
  }
  const observer = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.top = Math.max(1.07, (0.31 * h) / w)
    camera.right = (camera.top * w) / h
    camera.bottom = -camera.top
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    draw()
  })
  observer.observe(canvas)
  canvas.addEventListener('webglcontextlost', failed, { signal })

  const url = '/game/kukulcan/detail/' + id + '.glb'
  fetch(url, { signal })
    .then((response) => {
      if (!response.ok) throw Error('GLB ' + response.status)
      return response.arrayBuffer()
    })
    .then((data) => new GLTFLoader().parseAsync(data, ''))
    .then(({ scene: model }) => {
      if (signal.aborted) return disposeAll([model])
      root.add(model)
      const box = new T.Box3().setFromObject(model, true)
      model.position.sub(box.getCenter(new T.Vector3()))
      root.scale.setScalar(2 / box.getSize(new T.Vector3()).y)
      // Transparent canvas has no opaque backdrop for transmission to refract.
      model.traverse((mesh) => {
        if (!(mesh instanceof T.Mesh)) return
        const mat = mesh.material
        if (mat.name !== 'Glass' && mat.name !== 'Cristal claro') return
        const amber = mat.name === 'Glass'
        if (mat.isMeshPhysicalMaterial) mat.transmission = 0
        mat.color.set(amber ? 0xae5d13 : 0xc6e5df)
        mat.transparent = true
        mat.opacity = amber ? 0.82 : 0.46
        mat.roughness = 0.12
        mat.metalness = 0.14
        mat.side = T.DoubleSide
        mat.depthWrite = false
        mat.envMapIntensity = 1.6
      })
      const room = new RoomEnvironment()
      const pmrem = new T.PMREMGenerator(renderer)
      environment = pmrem.fromScene(room, 0.04)
      scene.environment = environment.texture
      room.dispose()
      pmrem.dispose()
      draw()
      ready()
    })
    .catch(() => {
      if (!signal.aborted) failed()
    })

  // Zoom towards the label by default. Vertical drags can still reach the cap.
  const labelOffset = ['joven', 'reposado', 'espadin'].includes(id) ? 0.58 : 0.88
  const limit = () => 1 - 1 / camera.zoom
  function zoom(factor: number) {
    const oldLimit = limit()
    camera.zoom = T.MathUtils.clamp(camera.zoom * factor, 1, 4)
    camera.updateProjectionMatrix()
    root.position.y = T.MathUtils.clamp(
      root.position.y + labelOffset * (limit() - oldLimit),
      -limit(),
      limit(),
    )
    draw()
  }
  function move(angle: number, height: number) {
    root.rotation.y += angle
    root.position.y = T.MathUtils.clamp(root.position.y + height, -limit(), limit())
    draw()
  }
  function reset() {
    root.rotation.y = 0
    zoom(1 / camera.zoom)
  }
  const pointers = new Map<number, PointerEvent>()
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, e)
    },
    { signal },
  )
  canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId), { signal })
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const last = pointers.get(e.pointerId)
      if (!last) return
      pointers.set(e.pointerId, e)
      if (pointers.size === 1) {
        move(
          (e.clientX - last.clientX) * 0.015,
          ((last.clientY - e.clientY) * 2.14) / canvas.clientHeight / camera.zoom,
        )
      } else if (pointers.size === 2) {
        const other = [...pointers.values()].find((p) => p !== e)!
        const distance = (p: PointerEvent) => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY)
        zoom(distance(e) / Math.max(distance(last), 1))
      }
    },
    { signal },
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * 0.002))
    },
    { passive: false, signal },
  )
  return {
    zoom,
    move,
    reset,
    dispose() {
      ac.abort()
      cancelAnimationFrame(frame)
      observer.disconnect()
      disposeAll([root])
      environment?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
