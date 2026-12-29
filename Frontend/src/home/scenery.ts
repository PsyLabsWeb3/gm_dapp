import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { size, trail } from '../game/scene/generation'
import { plantNursery } from '../game/scene/grove'
import { touches, type Solid } from './clearance'
import { coast, scatterSectors } from './coast'
import { emblem } from './emblem'
import { lawn } from './lawn'
import type { Spot } from './places'
import { ruin } from './ruin'
import cloudTexture from './assets/sky-clouds.png'
import { balcony, braziers, buildings, signSpots, cliffEdge, footprint, height, parapet, paved, plaza, terrain, wild, zones, type Box, gateway, dateStela, rampart, roads, shore } from './world'
import { mayaDate } from './lore'

export function release(root: T.Object3D) {
  const resources = new Set<{ dispose(): void }>()
  root.traverse((object) => {
    if (object instanceof T.InstancedMesh) resources.add(object)
    if (object instanceof T.DirectionalLight) resources.add(object.shadow)
    if (!(object instanceof T.Mesh || object instanceof T.Points || object instanceof T.Sprite)) return
    // All sprites share one shape, which belongs to the library.
    if (!(object instanceof T.Sprite)) resources.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      resources.add(material)
      for (const value of Object.values(material)) {
        if (value instanceof T.Texture) resources.add(value)
      }
      if (material instanceof T.ShaderMaterial) {
        for (const { value } of Object.values(material.uniforms)) {
          if (value instanceof T.Texture) resources.add(value)
        }
      }
    }
  })
  resources.forEach((resource) => resource.dispose())
}

type Surface = 'masonry' | 'ruin' | 'stucco' | 'wood' | 'thatch' | 'metal' | 'leaf' | 'bark' | 'ground'
type Finish = [Surface, number?]

// Texture and metalness for each material name used by the Blender models.
const finishes: Record<string, Finish> = {
  red: ['ruin'], red_dark: ['ruin'], sand: ['ruin'], stone: ['ruin'],
  cream: ['stucco'], clay: ['stucco'], dark: ['stucco'],
  wood: ['wood'], wood_dark: ['wood'], cacao: ['wood'], pod: ['wood'],
  thatch: ['thatch'], thatch_dark: ['thatch'],
  jade: ['metal', 0.35], jade_light: ['metal', 0.45], cloth: ['metal', 0.2],
  gold: ['metal', 0.75], coin: ['metal', 0.85], coin_dark: ['metal', 0.85],
  agave: ['leaf'], agave_dark: ['leaf'],
}

// The walls are bare limestone today, as the ruins are: these tints replace the painted palette.
const weathered: Record<string, number> = { red: 0xf4efe0, red_dark: 0xb9b5a6, sand: 0xfffaea, stone: 0xd6d3c8 }

const loadedTextures = new T.TextureLoader()

function textures(mobile: boolean) {
  const cache = new Map<string, T.MeshStandardMaterialParameters>()
  return (surface: Surface) => {
    let maps = cache.get(surface)
    if (!maps) {
      const load = (kind: string) => {
        const texture = loadedTextures.load('/game/home/tex/' + surface + '_' + kind + '.webp')
        texture.wrapS = texture.wrapT = T.RepeatWrapping
        texture.anisotropy = mobile ? 4 : 8
        if (kind === 'color') texture.colorSpace = T.SRGBColorSpace
        return texture
      }
      // Small leaves and bark keep their color detail without extra PBR texture reads on mobile.
      const simple = mobile && (surface === 'leaf' || surface === 'bark')
      maps = surface === 'ruin' ? ruin(mobile ? 4 : 8) : {
        map: load('color'),
        ...(simple ? {} : { normalMap: load('normal'), roughnessMap: load('rough') }),
        roughness: 1,
      }
      cache.set(surface, maps)
    }
    return maps
  }
}

// Gives the flat palette materials of a model the painted, worn finish of the game's props.
function finishModel(model: T.Object3D, maps: ReturnType<typeof textures>, done: Map<string, T.Material>) {
  model.traverse((object) => {
    if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return
    const flat = object.material
    const name = flat.name.replace('gm_', '')
    const finish = finishes[name]
    if (!finish) return
    let material = done.get(name)
    if (!material) {
      const [surface, metalness = 0] = finish
      material = new T.MeshStandardMaterial({
        ...maps(surface),
        // The colour maps average below white: lift the tint to keep the palette.
        color: name in weathered ? new T.Color(weathered[name]) : flat.color.clone().multiplyScalar(1.08),
        metalness,
      })
      done.set(name, material)
    }
    object.material = material
    flat.dispose()
  })
}

// Nightfall after a blood-red sunset: the sun half gone and the last crimson along the horizon.
const sunset = new T.Vector3(-0.58, 0.05, -0.81).normalize()

function sky(scene: T.Scene, mobile: boolean) {
  scene.fog = new T.FogExp2(0x170818, 0.0115)
  const clouds = loadedTextures.load(cloudTexture)
  clouds.wrapS = T.RepeatWrapping
  const dome = new T.Mesh(
    new T.SphereGeometry(150, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { sunDirection: { value: sunset }, clouds: { value: clouds } },
      vertexShader:
        'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 sunDirection;
        uniform sampler2D clouds;
        varying vec3 v;
        void main(){
          vec3 d=normalize(v);
          float h=max(0.,d.y);
          // Crimson only towards the sunset; over the sea the horizon is already violet.
          float west=smoothstep(-.6,.75,dot(normalize(d.xz+1e-5),normalize(sunDirection.xz)));
          vec3 col=mix(mix(vec3(.035,.018,.085),vec3(.3,.042,.04),west),mix(vec3(.024,.007,.064),vec3(.095,.007,.048),west),smoothstep(0.,.17,h));
          col=mix(col,vec3(.013,.003,.04),smoothstep(.1,.36,h));
          col=mix(col,vec3(.0012,.0016,.01),smoothstep(.3,.75,h));
          float facing=max(0.,dot(d,sunDirection));
          col+=vec3(1.,.13,.02)*(.14*pow(facing,8.)+.3*pow(facing,50.));
          col+=vec3(.95,.15,.05)*smoothstep(.9962,.9972,facing);
          // The cloud noise is baked on a cylinder around the viewer.
          float azimuth=atan(d.z,d.x)*0.159154943+0.5;
          float cloud=texture2D(clouds,vec2(azimuth,h/0.55)).r;
          float band=smoothstep(.5,.78,cloud)*smoothstep(.02,.09,h)*(1.-smoothstep(.3,.55,h));
          col=mix(col,mix(vec3(.013,.002,.018),vec3(.24,.026,.03),pow(facing,3.)),band*.85);
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  )
  // Centred on the camera: a fixed dome leaves the far plane from the edges of the city, as a black hole.
  dome.frustumCulled = false
  dome.onBeforeRender = (_renderer, _scene, camera) => {
    dome.position.copy(camera.position)
    dome.updateMatrixWorld()
  }
  scene.add(dome)

  // The sun is all but gone: what brightens the city now is its fires.
  // The key light comes low from the west, so shadows run long and facades still catch it.
  const sun = new T.DirectionalLight(0xac5450, 0.55)
  sun.position.set(-90, 36, 40)
  sun.target.position.set(0, 0, 0)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 45, bottom: -45, near: 1, far: 220 })
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 4096)
  sun.shadow.normalBias = 0.05
  sun.shadow.bias = -0.0004
  const fill = new T.DirectionalLight(0x465ab8, 0.36)
  fill.position.set(6, 5, 8)
  // Cold light off the sea, so the cliff and the sand do not vanish on the side away from the sun.
  const tide = new T.DirectionalLight(0x7088e0, 0.18)
  tide.position.set(80, 45, 12)
  scene.add(sun, sun.target, fill, tide, new T.HemisphereLight(0x575090, 0x0b0716, 0.45))
}

function ground(scene: T.Scene, maps: ReturnType<typeof textures>, mobile: boolean) {
  const divisions = mobile ? 64 : 220
  const geometry = new T.PlaneGeometry(220, 220, divisions, divisions)
  geometry.rotateX(-Math.PI / 2)
  const positions = geometry.attributes.position
  // Lawn in the city and a darker floor under the jungle.
  const grass = new T.Color().setRGB(0.3, 0.62, 0.16)
  const green = new T.Color(0x57762e)
  const tint = new T.Color()
  // Pale enough to be told from the sea, no more: it is night.
  const rock = new T.Color().setRGB(0.4, 0.39, 0.38)
  const sand = new T.Color().setRGB(0.72, 0.72, 0.76)
  const wet = new T.Color().setRGB(0.4, 0.39, 0.4)
  const colors: number[] = []
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i)
    const z = positions.getZ(i)
    positions.setY(i, terrain(x, z) - 0.06)
    const noise = 0.9 + 0.07 * Math.cos(x * 0.8 + z * 0.27) + 0.07 * Math.sin(z * 0.53 - x * 0.75)
    const outside = wild(x, z)
    tint.copy(grass).lerp(green, T.MathUtils.smoothstep(Math.min(outside, trail(x, z) + 2), -2, 3))
    tint.multiplyScalar(noise)
    const over = x - cliffEdge(z)
    if (over > 0) {
      tint.copy(rock).lerp(sand, T.MathUtils.smoothstep(over, 3, 6))
      tint.lerp(wet, T.MathUtils.smoothstep(over, shore - 3, shore)).multiplyScalar(noise)
    }
    colors.push(tint.r, tint.g, tint.b)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  // 220 m of ground, one texture repetition every 3 m.
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 73, uv.getY(i) * 73)
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ ...maps('ground'), vertexColors: true, color: new T.Color().setScalar(1.1) }))
  mesh.receiveShadow = true
  scene.add(mesh)
}

// Sacbé: the raised white roads from the plaza to every building.
function causeways(scene: T.Scene, maps: ReturnType<typeof textures>) {
  const stone = new T.MeshStandardMaterial({ ...maps('masonry'), color: 0xc9c4a0 })
  const edge = new T.MeshStandardMaterial({ ...maps('metal'), color: 0x35abc4, metalness: 0.1, roughnessMap: null })
  const slab = new T.BoxGeometry(1, 1, 1)
  const tilesByMaterial = new Map([[stone, [] as T.Matrix4[]], [edge, [] as T.Matrix4[]]])
  const tile = new T.Object3D()
  function lay(material: T.MeshStandardMaterial, x: number, y: number, z: number, width: number, length: number, turn: number) {
    tile.position.set(x, y, z)
    tile.scale.set(width, 0.08, length)
    tile.rotation.y = turn
    tile.updateMatrix()
    tilesByMaterial.get(material)!.push(tile.matrix.clone())
  }
  // Every road, the entrance included, is built the same way and ends under the rim of the plaza.
  for (const end of roads) {
    const dx = end.x - plaza.x
    const dz = end.z - plaza.z
    const length = Math.hypot(dx, dz)
    const turn = Math.atan2(dx, dz)
    const tiles = Math.ceil((length - 9) / 2)
    const step = (length - 9) / tiles
    for (let k = 0; k < tiles; k++) {
      const at = (9 + (k + 0.5) * step) / length
      lay(stone, plaza.x + dx * at, 0, plaza.z + dz * at, 3.4, step - 0.08, turn)
      for (const side of [-1, 1]) {
        lay(edge, plaza.x + dx * at + Math.cos(turn) * side * 1.9, 0.006, plaza.z + dz * at - Math.sin(turn) * side * 1.9, 0.3, step, turn)
      }
    }
  }
  for (const [material, matrices] of tilesByMaterial) scatterSectors(scene, slab, material, matrices)
  const round = new T.CylinderGeometry(10, 10, 0.06, 72)
  // One texture repetition every 3 m, as on the roads, instead of one stretched over 20 m.
  const uv = round.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 7)
  const disc = new T.Mesh(round, stone)
  disc.position.set(plaza.x, 0.025, plaza.z)
  disc.receiveShadow = true
  scene.add(disc)
}

const signFont = 'Caesar Dressing'

// The Guerrero Maya logo on the gateway, facing those who arrive.
function logo(scene: T.Scene) {
  const map = loadedTextures.load('/game/home/logo.png')
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const material = new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22 })
  const face = new T.Mesh(new T.PlaneGeometry(3, 3), material)
  face.position.set(gateway.x, 5.45, gateway.z + 0.81)
  scene.add(face)
}

async function lettering(scene: T.Scene, disposed: () => boolean) {
  try {
    const font = new FontFace(signFont, 'url(/game/home/fonts/CaesarDressing-Regular.ttf)')
    document.fonts.add(await font.load())
    // The text face, declared in home.css, for the everyday date of the date stele.
    await document.fonts.load('700 46px Almendra')
  } catch {
    // The serif fallback keeps the signs readable.
  }
  if (disposed()) return
  for (const { label, x, z, turn } of signSpots()) {
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = 270
    const context = canvas.getContext('2d')!
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    // One or two lines, whichever lets the letters be larger.
    const words = label.split(' ')
    const lines = label.length > 12 && words.length > 1 ? words : [label]
    const size = lines.length > 1 ? 112 : 150
    context.font = size + "px '" + signFont + "', Georgia, serif"
    lines.forEach((line, row) => {
      const y = 140 + (row - (lines.length - 1) / 2) * size * 0.98
      // A light edge under dark paint reads as carved into the stone; a soft golden shine around
      // it makes the name stand out at dusk.
      context.shadowColor = 'rgba(255,184,56,0.95)'
      context.shadowBlur = 24
      context.fillStyle = '#fff3d0'
      context.fillText(line, 387, y + 4, 730)
      context.shadowBlur = 0
      context.fillStyle = '#4a1f12'
      context.fillText(line, 384, y, 730)
    })
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 8
    // Lit a little by itself, so the shine around the name holds at night.
    const paint = new T.MeshStandardMaterial({
      map: texture, transparent: true, roughness: 0.9,
      emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.3,
    })
    const face = new T.Mesh(new T.PlaneGeometry(2.48, 0.87), paint)
    face.position.set(x + Math.sin(turn) * 0.13, 1.76, z + Math.cos(turn) * 0.13)
    face.rotation.y = turn
    scene.add(face)
  }
}

// A Maya number: a dot is one, a bar is five and a shell is zero.
function numeral(context: CanvasRenderingContext2D, value: number, x: number, y: number) {
  if (value === 0) {
    context.beginPath()
    context.ellipse(x, y, 62, 30, 0, 0, Math.PI * 2)
    for (const dx of [-24, 0, 24]) {
      context.moveTo(x + dx, y - 18)
      context.lineTo(x + dx * 0.6, y + 18)
    }
    context.stroke()
    return
  }
  const bars = Math.floor(value / 5)
  const dots = value % 5
  let top = y - ((dots ? 32 : 0) + bars * 22) / 2
  if (dots) {
    context.beginPath()
    for (let k = 0; k < dots; k++) {
      const cx = x + (k - (dots - 1) / 2) * 42
      context.moveTo(cx + 13, top + 13)
      context.arc(cx, top + 13, 13, 0, Math.PI * 2)
    }
    context.fill()
    top += 32
  }
  for (let k = 0; k < bars; k++) context.fillRect(x - 84, top + k * 22, 168, 16)
}

// Today's date on the stele, in the Long Count read from top to bottom.
function calendar(scene: T.Scene) {
  const now = new Date()
  const today = mayaDate(now)
  const common = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const canvas = document.createElement('canvas')
  canvas.width = 540
  canvas.height = 880
  const context = canvas.getContext('2d')!
  context.lineWidth = 9
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  // A light edge under dark paint reads as carved into the stone, as on the signs.
  for (const [color, offset] of [['#fff3d0', 4], ['#3a150b', 0]] as const) {
    context.fillStyle = context.strokeStyle = color
    context.font = "84px '" + signFont + "', Georgia, serif"
    context.fillText('MAYA DATE', 270 + offset, 66 + offset, 510)
    today.longCount.forEach((value, k) => numeral(context, value, 270 + offset, 188 + k * 112 + offset))
    context.font = "46px '" + signFont + "', Georgia, serif"
    context.fillText(today.tzolkin + '  ' + today.haab, 270 + offset, 764 + offset, 510)
    // The everyday date underneath says what the numbers above stand for.
    context.font = '700 46px Almendra, Georgia, serif'
    context.fillText(common, 270 + offset, 828 + offset, 510)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const face = new T.Mesh(
    new T.PlaneGeometry(1.35, 2.2),
    new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.9 }),
  )
  face.position.set(dateStela.x + Math.sin(dateStela.turn) * 0.32, 1.82, dateStela.z + Math.cos(dateStela.turn) * 0.32)
  face.rotation.y = dateStela.turn
  scene.add(face)
}

// Plants stay out of the city.
const cleared = (x: number, z: number) => wild(x, z) < 1.5
  || x > cliffEdge(z) - 3
  || Math.hypot(x - headland.x, z - headland.z) < 9
  || x > rampart.west - 3 && (Math.abs(z - rampart.north) < 3 || Math.abs(z - rampart.south) < 3)
  || Math.abs(x - rampart.west) < 3 && z > rampart.north && z < rampart.south

// The jungle grows last, around whatever has been built: nothing stands on a road or a floor,
// and a tree that would run through a wall or a roof is not there at all.
function jungle(
  scene: T.Scene, nursery: ReturnType<typeof plantNursery>, obstacles: Box[],
  maps: ReturnType<typeof textures>, solids: readonly Solid[],
) {
  const matrix = new T.Matrix4()
  const point = new T.Vector3()
  const scale = new T.Vector3()
  const centre = new T.Vector3()
  const skins = new Map<Surface, T.MeshStandardMaterial>()
  const onStone = (x: number, z: number) => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([dx, dz]) => paved(x + dx, z + dz))
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const group = new T.Group()
      const ox = i * size
      const oz = j * size
      group.position.set(ox, 0, oz)
      const trunks: { x: number; z: number; box: Box }[] = []
      const plants = nursery.grow(
        group, 7, i, j, null,
        (x, z) => height(x + ox, z + oz),
        (x, _y, z, w, d) => {
          trunks.push({ x, z, box: { minX: x + ox - w / 2, maxX: x + ox + w / 2, minZ: z + oz - d / 2, maxZ: z + oz + d / 2 } })
        },
      )
      // Which tree a crown part belongs to: the nursery sets the three clumps of a leafy crown a meter
      // around its trunk and the fronds of a palm right on it.
      const owner = (batch: number, k: number) => {
        const lean = batch === 1 ? 1 : 0
        const x = point.x - lean * Math.cos((k % 3) * 2.1)
        const z = point.z - lean * Math.sin((k % 3) * 2.1)
        return trunks.findIndex((trunk) => Math.hypot(trunk.x - x, trunk.z - z) < 0.05)
      }
      // A tree goes away whole, so no crown is left floating: first find out which ones must go.
      const felled = new Set<number>()
      const loose = plants.map(() => new Set<number>())
      plants.forEach((mesh, batch) => {
        mesh.geometry.computeBoundingSphere()
        const sphere = mesh.geometry.boundingSphere!
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, matrix)
          point.setFromMatrixPosition(matrix)
          scale.setFromMatrixScale(matrix)
          centre.copy(sphere.center).applyMatrix4(matrix)
          const radius = sphere.radius * Math.max(scale.x, scale.y, scale.z)
          const x = point.x + ox
          const z = point.z + oz
          const foot = height(x, z)
          if (batch === 0) {
            // The trunk, checked from the ground to the top.
            let gone = cleared(x, z) || onStone(x, z)
            for (let y = 0.3; !gone && y < scale.y; y += 0.8) gone = touches(solids, x, foot + y, z, 0.3 * scale.x)
            if (gone) felled.add(k)
            continue
          }
          const tree = owner(batch, k)
          const crown = point.y - foot > 2.5 && tree >= 0
          const hit = touches(solids, centre.x + ox, centre.y, centre.z + oz, radius)
          if (crown) {
            if (hit) felled.add(tree)
          } else if (hit || cleared(x, z) || onStone(x, z)) loose[batch].add(k)
        }
      })
      // Now take away every part of the trees that go.
      plants.forEach((mesh, batch) => {
        const color = new T.Color()
        let count = 0
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, matrix)
          point.setFromMatrixPosition(matrix)
          const above = point.y - height(point.x + ox, point.z + oz) > 2.5
          const tree = batch === 0 ? k : above ? owner(batch, k) : -1
          if (felled.has(tree) || loose[batch].has(k)) continue
          mesh.setMatrixAt(count, matrix)
          if (mesh.instanceColor) {
            mesh.getColorAt(k, color)
            mesh.setColorAt(count, color)
          }
          count++
        }
        mesh.count = count
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        if (!count) mesh.visible = false
      })
      obstacles.push(...trunks.filter((_, k) => !felled.has(k)).map((trunk) => trunk.box))
      // Bark, foliage and rock finishes over the nursery's flat materials (trunks, crowns, rocks).
      const finish: Record<number, Surface> = { 0: 'bark', 1: 'leaf', 3: 'masonry' }
      for (const [batch, surface] of Object.entries(finish)) {
        let material = skins.get(surface)
        if (!material) {
          material = new T.MeshStandardMaterial({ ...maps(surface), color: new T.Color().setScalar(1.3), flatShading: true })
          skins.set(surface, material)
        }
        plants[Number(batch)].material = material
      }
      // The flowers ignore the lights: dim them by hand so they do not spark in the dark.
      ;(plants[4].material as T.MeshBasicMaterial).color.setScalar(0.15)
      scene.add(group)
    }
  }
}

type Place = {
  url: string
  x: number
  z: number
  turn: number
  y?: number
  // Scale a model to this height. Home models are already in meters.
  height?: number
  // Set for the pieces that hover in a golden light: how far into the swing each one starts, and
  // where its light hangs, just behind it.
  float?: { phase: number; glow: { x: number; y: number; z: number; size: number } }
  // Shortens a piece of wall along its length.
  width?: number
  // Footprints that block the player, in the model's own coordinates.
  solid?: (readonly [number, number, number, number])[]
}

const home = (name: string) => '/game/home/' + name + '.glb'
const bottles = ['joven', 'colibri', 'lagartija', 'reposado', 'pintada', 'espadin', 'violeta']
// Game pieces shown as the NFT collection, with their height in meters. 'kukulcan' is the warrior.
const exhibits = [['arma', 1.1], ['kukulcan', 1.5], ['martillo', 0.95], ['kukulcan', 1.8], ['icono', 1.1], ['kukulcan', 1.5], ['arma', 1.1]] as const
type Structure = { name: string; x: number; z: number; turn?: number; width?: number; solid: (readonly [number, number, number, number])[] }

const headland = { x: 60, z: -36 }

// The wall of the city, eight meters at a time, with three gates choked by stones and two towers.
function walls(): Structure[] {
  const { west, north, south } = rampart
  const run = (count: number, gate: number, at: (k: number) => { x: number; z: number }, turn: number) =>
    Array.from({ length: count }, (_, k) => ({ name: k === gate ? 'puerta_muralla' : 'muralla', ...at(k), turn, solid: [] }))
  // On the sea side the wall stops flush with the parapet: the last piece of each run is cut short.
  const cut = (pieces: Structure[]) => {
    const last = pieces[pieces.length - 1]
    const start = last.x - 4
    return [...pieces.slice(0, -1), { ...last, x: (start + parapet) / 2, width: (parapet - start) / 8 }]
  }
  return [
    ...run(15, 8, (k) => ({ x: west, z: -60 + 8 * k }), Math.PI / 2),
    ...cut(run(13, 8, (k) => ({ x: -50 + 8 * k, z: north }), 0)),
    ...cut(run(13, 6, (k) => ({ x: -48 + 8 * k, z: south }), 0)),
    { name: 'atalaya', x: west, z: north, solid: [] },
    { name: 'atalaya', x: west, z: south, solid: [] },
  ]
}

// Turns a structure so its front looks at the plaza.
const facing = (x: number, z: number) => Math.atan2(plaza.x - x, plaza.z - z)

// The rest of the city: it has no interaction, it makes the zones feel like one place.
function city(): Structure[] {
  const list: Structure[] = []
  // Corbel arches over every causeway.
  for (const { site, spot } of zones) {
    // No arch on the temple road: it would hide the summit of the pyramid.
    if (!site.clear || spot.x === plaza.x && spot.z < plaza.z) continue
    const length = Math.hypot(spot.x - plaza.x, spot.z - plaza.z)
    const x = plaza.x + ((spot.x - plaza.x) / length) * 14.5
    const z = plaza.z + ((spot.z - plaza.z) / length) * 14.5
    list.push({ name: 'arco', x, z, turn: facing(x, z), solid: [[-3.1, 0, 1.5, 1.5], [3.1, 0, 1.5, 1.5]] })
  }
  // Everything is mirrored across the north-south axis and stands in the gaps between roads.
  const pair = (name: string, x: number, z: number, solid: Structure['solid']) => {
    for (const side of [-1, 1]) list.push({ name, x: side * x, z, turn: facing(side * x, z), solid })
  }
  const temple: Structure['solid'] = [[0, 0, 10, 10], [0, -0.1, 2.8, 12.4]]
  for (const [x, z] of [[38, 4], [28, -44], [30, 44]]) pair('templo_menor', x, z, temple)
  // One more stands alone out on the headland.
  list.push({ name: 'templo_menor', ...headland, turn: facing(headland.x, headland.z), solid: [] })
  // The two temples that flank the way to the pyramid wear the rain god masks on their corners.
  pair('templo_mascaras', 18, -27, temple)
  pair('casa', 18, 35, [[0, 0.2, 9, 7.8]])
  pair('muro', 11.5, -16, [[0, 0, 7, 0.8]])
  list.push({ name: 'juego_pelota', x: 36, z: -30, turn: 0.5, solid: [[-5, 0, 2.8, 14.2], [5, 0, 2.8, 14.2]] })
  list.push({ name: 'observatorio', x: -40, z: -28, turn: facing(-40, -28), solid: [[0, 0, 11, 11], [0, 6, 2.8, 2.4]] })
  for (const x of [-3.6, 3.6]) list.push({ name: 'serpiente', x, z: -12, solid: [[0, 0.3, 1.2, 1.8]] })
  pair('chacmool', 7.4, -25, [[0, 0, 2.6, 1.2]])
  // Stelae along the way to the temple and beside the gateway.
  for (const [x, z] of [[6, -15], [6, -21], [12, 25]]) pair('estela', x, z, [[0, 0, 2.6, 1.5]])
  return list
}

function layout() {
  const places: Place[] = zones.map(({ slug, site }) => ({ url: home(buildings[slug].name), ...site, solid: buildings[slug].solid }))
  for (const { name, x, z, turn = 0, solid, width } of [...city(), ...walls()]) places.push({ url: home(name), x, z, turn, solid, width })
  for (const [x, z] of braziers) places.push({ url: home('brasero'), x, z, turn: 0, solid: [[0, 0, 1, 1]] })
  // The collection on the palace pedestals.
  const palace = zones.find((zone) => zone.slug === 'collections')!.site
  exhibits.forEach(([piece, height], k) => {
    const at = footprint(palace, [-6 + k * 2, 0.7, 0, 0])
    const behind = footprint(palace, [-6 + k * 2, 0.35, 0, 0])
    places.push({
      url: '/game/kukulcan/' + piece + '.glb', x: at.minX, z: at.minZ, y: 1.55, height, turn: palace.turn,
      float: { phase: k * 0.9, glow: { x: behind.minX, y: 1.55 + height / 2, z: behind.minZ, size: height * 1.5 } },
    })
  })
  // The bottles belong to the maguey house: a table of them beside the door.
  const house = zones.find((zone) => zone.slug === 'mezcal')!.site
  const table = footprint(house, [0, 3.9, 0, 0])
  places.push({ url: home('mostrador'), x: table.minX, z: table.minZ, turn: house.turn, solid: [[0, 0, 6.2, 0.9]] })
  bottles.forEach((bottle, k) => {
    const at = footprint(house, [-2.4 + k * 0.8, 3.9, 0, 0])
    places.push({ url: '/game/kukulcan/' + bottle + '.glb', x: at.minX, z: at.minZ, y: 0.9, height: 0.8, turn: house.turn })
  })
  places.push({ url: home('estela_fecha'), ...dateStela, solid: [[0, 0, 2.2, 1.1]] })
  for (const { x, z, turn } of signSpots()) places.push({ url: home('letrero'), x, z, turn, solid: [[0, 0, 3.4, 0.6]] })
  places.push({ url: home('portal'), ...gateway, turn: 0, solid: [[-7, 0, 1.7, 1.7], [7, 0, 1.7, 1.7]] })
  // The game's own treasure chests, full of coins, in front of the market.
  const market = zones.find((zone) => zone.slug === 'tokenomics')!.site
  for (const x of [-2.4, 2.4]) {
    const at = footprint(market, [x, 2.6, 0, 0])
    places.push({ url: '/game/kukulcan/cofre.glb', x: at.minX, z: at.minZ, height: 1.3, turn: market.turn, solid: [[0, 0, 1.1, 1.1]] })
  }
  // The great $MZCAL coin hovers over its pedestal, between the two chests.
  const at = footprint(market, [0, 3, 0, 0])
  const behind = footprint(market, [0, 2.7, 0, 0])
  places.push({
    url: home('moneda'), x: at.minX, z: at.minZ, y: 1.82, turn: market.turn,
    float: { phase: 0, glow: { x: behind.minX, y: 1.82, z: behind.minZ, size: 3.6 } },
  })
  // Maguey fields along the entrance road.
  for (const side of [-1, 1]) {
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 4; col++) {
        const x = side * (5.5 + col * 2.6)
        const z = 28 + row * 3
        places.push({ url: home('maguey'), x, z, turn: row * 2.1 + col, solid: [[0, 0, 1.2, 1.2]] })
      }
    }
  }
  return places
}

// Soft round gradient used to fake light: real point lights are too expensive here.
function halo(stops = ['rgba(255,190,90,1)', 'rgba(255,100,25,0.4)', 'rgba(255,60,0,0)']) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')!
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, stops[0])
  gradient.addColorStop(0.4, stops[1])
  gradient.addColorStop(1, stops[2])
  context.fillStyle = gradient
  context.fillRect(0, 0, 128, 128)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

function flames(scene: T.Scene) {
  const geometry = new T.OctahedronGeometry(0.22, 1)
  const material = new T.MeshBasicMaterial({ color: 0xffa02a, toneMapped: false, fog: false })
  const map = halo()
  const glow = { map, transparent: true, depthWrite: false, blending: T.AdditiveBlending }
  const aura = new T.SpriteMaterial({ ...glow, opacity: 0.8 })
  const pool = new T.MeshBasicMaterial({ ...glow, opacity: 0.34 })
  const floor = new T.PlaneGeometry(8.5, 8.5).rotateX(-Math.PI / 2)
  const list = braziers.map(([x, z]) => {
    const flame = new T.Mesh(geometry, material)
    flame.position.set(x, 1.82, z)
    const sprite = new T.Sprite(aura)
    sprite.position.set(x, 1.95, z)
    const light = new T.Mesh(floor, pool)
    light.position.set(x, 0.06, z)
    scene.add(flame, sprite, light)
    return { flame, sprite }
  })
  return (time: number) => list.forEach(({ flame, sprite }, i) => {
    flame.scale.set(0.8, 1.7 + 0.35 * Math.sin(time * 10 + i * 8), 0.8)
    sprite.scale.setScalar(2.6 + 0.3 * Math.sin(time * 13 + i * 3))
  })
}

// Slow hovering of the collection and the great coin, each wrapped in a little golden light.
function hover(scene: T.Scene) {
  const map = halo(['rgba(255,220,130,0.9)', 'rgba(255,184,60,0.45)', 'rgba(255,170,40,0)'])
  const light = new T.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.55, fog: false })
  const list: { root: T.Object3D; sprite: T.Sprite; y: number; glow: number; phase: number }[] = []
  return {
    add(root: T.Object3D, { phase, glow }: NonNullable<Place['float']>) {
      const sprite = new T.Sprite(light)
      sprite.position.set(glow.x, glow.y, glow.z)
      sprite.scale.setScalar(glow.size)
      scene.add(sprite)
      list.push({ root, sprite, y: root.position.y, glow: glow.y, phase })
    },
    update(time: number) {
      for (const piece of list) {
        const rise = 0.07 * Math.sin(time * 1.5 + piece.phase)
        piece.root.position.y = piece.y + rise
        piece.sprite.position.y = piece.glow + rise
      }
    },
  }
}

// The great coin keeps the chest's own texture, and shows it in its own light: night gives its
// metal nothing to mirror.
function gild(model: T.Object3D) {
  model.traverse((object) => {
    if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return
    object.material.emissive.set(0xffffff)
    object.material.emissiveMap = object.material.map
    object.material.emissiveIntensity = 0.12
  })
}

// Repeated opaque scenery has identical geometry and materials within each model.
function collectInstances(
  root: T.Group, batches: Map<T.BufferGeometry, Map<T.Material, T.Matrix4[]>>,
) {
  const meshes: T.Mesh<T.BufferGeometry, T.Material>[] = []
  let supported = true
  root.updateMatrixWorld(true)
  root.traverseVisible((object) => {
    if (!(object instanceof T.Mesh)) return
    if (object instanceof T.SkinnedMesh || Array.isArray(object.material) ||
        object.material.transparent || object.morphTargetInfluences || object.matrixWorld.determinant() <= 0) {
      supported = false
    } else {
      meshes.push(object)
    }
  })
  if (!supported || !meshes.length) return false
  for (const mesh of meshes) {
    let byMaterial = batches.get(mesh.geometry)
    if (!byMaterial) {
      byMaterial = new Map()
      batches.set(mesh.geometry, byMaterial)
    }
    let matrices = byMaterial.get(mesh.material)
    if (!matrices) {
      matrices = []
      byMaterial.set(mesh.material, matrices)
    }
    matrices.push(mesh.matrixWorld.clone())
  }
  return true
}

export async function scenery(scene: T.Scene, disposed: () => boolean, mobile: boolean) {
  const obstacles: Box[] = []
  sky(scene, mobile)
  const maps = textures(mobile)
  const finished = new Map<string, T.Material>()
  ground(scene, maps, mobile)
  causeways(scene, maps)
  logo(scene)
  const waves = coast(scene, maps, mobile)
  const nursery = plantNursery()
  const burn = flames(scene)
  const hovering = hover(scene)
  const animate = (time: number) => {
    burn(time)
    hovering.update(time)
    waves(time)
  }
  const places = layout()
  // Where the city can be heard: every fire, the artisan workshop and the chests of the market.
  const workshop = zones.find((zone) => zone.slug === 'mint')!.site
  const audible: Spot[] = [
    ...braziers.map(([x, z]) => ({ kind: 'fire' as const, x, z })),
    ...places.filter((place) => place.url.endsWith('cofre.glb')).map(({ x, z }) => ({ kind: 'coins' as const, x, z })),
    { kind: 'forge', x: workshop.x, z: workshop.z },
  ]
  const loader = new GLTFLoader()
  const models = new Map<string, T.Group>()
  await Promise.all([...new Set(places.map((place) => place.url))].map(async (url) => {
    const { scene: model } = await loader.loadAsync(url)
    if (disposed()) return release(model)
    model.traverse((object) => {
      if (!(object instanceof T.Mesh)) return
      object.castShadow = object.receiveShadow = true
    })
    finishModel(model, maps, finished)
    if (url === home('moneda')) gild(model)
    models.set(url, model)
  }))
  await lettering(scene, disposed)
  if (disposed()) return { obstacles, animate, nursery, audible }
  calendar(scene)
  await emblem(scene, disposed)
  if (disposed()) return { obstacles, animate, nursery, audible }

  // The parapet over the sea and the balcony, then every model as it is placed.
  const deck = { x: (balcony.minX + balcony.maxX) / 2, z: (balcony.minZ + balcony.maxZ) / 2 }
  const solids: Solid[] = [
    { x: parapet, y: 0, z: -2.5, turn: 0, box: new T.Box3(new T.Vector3(-0.35, -0.1, -58.5), new T.Vector3(0.35, 0.8, 58.5)) },
    { ...deck, y: 0, turn: 0, box: new T.Box3(new T.Vector3(-3.1, -0.9, -3.6), new T.Vector3(3.1, 0.8, 3.6)) },
  ]

  const repeats = new Map<string, number>()
  const batches = new Map<T.BufferGeometry, Map<T.Material, T.Matrix4[]>>()
  for (const place of places) repeats.set(place.url, (repeats.get(place.url) ?? 0) + 1)

  for (const place of places) {
    const model = clone(models.get(place.url)!)
    const root = new T.Group()
    root.add(model)
    if (place.height) {
      const box = new T.Box3().setFromObject(model, true)
      const center = box.getCenter(new T.Vector3())
      model.position.sub(center.setY(box.min.y))
      root.scale.setScalar(place.height / (box.max.y - box.min.y))
    }
    if (place.width) root.scale.x = place.width
    solids.push({ x: place.x, y: place.y ?? 0, z: place.z, turn: place.turn, box: new T.Box3().setFromObject(root) })
    root.position.set(place.x, place.y ?? 0, place.z)
    root.rotation.y = place.turn
    if (place.float || repeats.get(place.url)! < 2 || !collectInstances(root, batches)) scene.add(root)
    if (place.float) hovering.add(root, place.float)
    for (const solid of place.solid ?? []) obstacles.push(footprint(place, solid))
  }
  for (const [geometry, byMaterial] of batches) {
    for (const [material, matrices] of byMaterial) {
      scatterSectors(scene, geometry, material, matrices, { castShadow: true })
    }
  }
  jungle(scene, nursery, obstacles, maps, solids)
  lawn(scene, maps, obstacles, solids, mobile)
  return { obstacles, animate, nursery, audible }
}
