export function controls(canvas: HTMLCanvasElement, interact: () => void, pause: () => void) {
  const keys = new Set<string>()
  const ac = new AbortController()
  const opts = { signal: ac.signal }
  let drag: number | undefined
  let lastX = 0,
    lastY = 0
  const input = {
    x: 0,
    y: 0,
    run: false,
    yaw: 0,
    pitch: 0.28,
    zoom: 1,
    reset() {
      keys.clear()
      drag = undefined
      input.x = input.y = 0
      input.run = false
    },
    motion() {
      return {
        x: input.x + Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
        y: input.y + Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
        run: input.run || keys.has('ShiftLeft') || keys.has('ShiftRight'),
      }
    },
    dispose: () => ac.abort(),
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      keys.add(e.code)
      if (e.code === 'KeyE') interact()
      if (e.code === 'Escape') pause()
    },
    opts,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), opts)
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (drag !== undefined) return
      canvas.setPointerCapture(e.pointerId)
      drag = e.pointerId
      lastX = e.clientX
      lastY = e.clientY
    },
    opts,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== drag) return
      input.yaw -= (e.clientX - lastX) * 0.006
      input.pitch = Math.max(0.04, Math.min(1.12, input.pitch + (e.clientY - lastY) * 0.005))
      lastX = e.clientX
      lastY = e.clientY
    },
    opts,
  )
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      if (e.pointerId === drag) drag = undefined
    },
    opts,
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      input.zoom = Math.max(0.72, Math.min(1.5, input.zoom + e.deltaY * 0.001))
    },
    { ...opts, passive: true },
  )
  return input
}
