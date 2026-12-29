// The project's shield, painted large on the floor at the heart of the plaza. The artwork is the
// official file as it is; only the wear of paint on stone is laid over it.
import * as T from 'three'
import { random } from './coast'
import { plaza } from './world'

const across = 8

export async function emblem(scene: T.Scene, disposed: () => boolean) {
  const load = (url: string) => new T.ImageLoader().loadAsync(url)
  const [shield, stone] = await Promise.all([load('/game/home/logo.png'), load('/game/home/tex/masonry_color.webp')])
  if (disposed()) return
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = Math.round((1024 * shield.height) / shield.width)
  const { width, height } = canvas
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(shield, 0, 0, width, height)
  // The joints of the paving show through, and the paint ends where the shield does.
  context.globalCompositeOperation = 'multiply'
  context.globalAlpha = 0.35
  context.drawImage(stone, 0, 0, width, height)
  context.globalAlpha = 1
  context.globalCompositeOperation = 'destination-in'
  context.drawImage(shield, 0, 0, width, height)
  // Flakes where feet and rain have taken the paint away.
  context.globalCompositeOperation = 'destination-out'
  const rand = random(819)
  for (let i = 0; i < 1400; i++) {
    const size = rand() ** 5 * 11 + 1
    context.globalAlpha = 0.2 + rand() * 0.5
    context.beginPath()
    context.ellipse(rand() * width, rand() * height, size, size * (0.4 + rand()), rand() * 3, 0, Math.PI * 2)
    context.fill()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 16
  const mesh = new T.Mesh(
    new T.PlaneGeometry(across, (across * height) / width).rotateX(-Math.PI / 2),
    // A trace of its own light so the colours can still be told apart at dusk.
    new T.MeshStandardMaterial({
      map, transparent: true, depthWrite: false, roughness: 0.95,
      emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.32,
    }),
  )
  // Its head points north: it reads upright to whoever arrives by the entrance road.
  mesh.position.set(plaza.x, 0.062, plaza.z)
  mesh.receiveShadow = true
  scene.add(mesh)
}
