import * as T from 'three'

// Inlaid stone with a stepped border. The same tile repeats along the central walk.
function tile() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = '#234843'
  c.fillRect(0, 0, 512, 512)
  let seed = 19
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      c.fillStyle = 'hsl(38,34%,' + (54 + random() * 11) + '%)'
      c.beginPath()
      c.roundRect(128 * i + 2, 128 * j + 2, 124, 124, 6)
      c.fill()
    }
  for (let i = 0; i < 2; i++) {
    c.fillStyle = '#15534a'
    c.fillRect(0, 0, 55, 512)
    c.strokeStyle = '#edbd68'
    c.lineWidth = 4
    for (let y = 0; y < 512; y += 64) {
      c.beginPath()
      c.moveTo(11, y)
      c.lineTo(11, y + 45)
      c.lineTo(43, y + 45)
      c.lineTo(43, y + 16)
      c.lineTo(27, y + 16)
      c.lineTo(27, y + 31)
      c.stroke()
    }
    c.fillStyle = '#ecc077'
    c.fillRect(51, 0, 4, 512)
    c.fillRect(60, 0, 3, 512)
    c.translate(512, 0)
    c.scale(-1, 1)
  }
  for (let i = 0; i < 25000; i++) {
    c.fillStyle = random() > 0.5 ? '#32200818' : '#fff3d414'
    c.fillRect(random() * 512, random() * 512, random() * 4, random() * 4)
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapT = T.RepeatWrapping
  tex.repeat.set(1, 4)
  tex.anisotropy = 4
  return tex
}
export function paving(scene: T.Scene) {
  const strip = new T.Mesh(new T.PlaneGeometry(3.2, 13), new T.MeshStandardMaterial({ map: tile() }))
  strip.rotation.x = -Math.PI / 2
  strip.position.set(0, 0.012, 5.5)
  strip.receiveShadow = true
  scene.add(strip)
  const base = new T.Mesh(new T.BoxGeometry(24, 1.55, 6.8), new T.MeshStandardMaterial({ color: 0x87623b }))
  base.position.set(0, 0.68, -8.4)
  base.receiveShadow = true
  scene.add(base)
  const tiles = new T.InstancedMesh(new T.BoxGeometry(1.97, 0.08, 1.66), new T.MeshStandardMaterial(), 48)
  for (let i = 0; i < 48; i++) {
    tiles.setMatrixAt(
      i,
      new T.Matrix4().makeTranslation(-11 + (i % 12) * 2, 1.46, -5.85 - 1.7 * Math.floor(i / 12)),
    )
    tiles.setColorAt(i, new T.Color([0xbfa884, 0xb6a077, 0xb3a078, 0xa7936c, 0xc5b38b][i % 5]))
  }
  tiles.receiveShadow = true
  scene.add(tiles)
}
