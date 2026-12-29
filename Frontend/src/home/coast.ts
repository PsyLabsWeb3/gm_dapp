// Everything east of the bluff: the sea, the coconut palms, the craggy face of the cliff and its parapet.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { balcony, cliffEdge, lookout, parapet, seaLevel, shore, terrain } from './world'

type Maps = (surface: 'masonry' | 'stucco' | 'bark' | 'leaf') => T.MeshStandardMaterialParameters

// Repeatable numbers: the coast looks the same on every visit.
export function random(seed: number) {
  let n = seed
  return () => {
    n = (n + 0x6d2b79f5) | 0
    let v = Math.imul(n ^ (n >>> 15), 1 | n)
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v)
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}

function sea(scene: T.Scene) {
  const width = 150
  const geometry = new T.PlaneGeometry(width, 400, 1, 400)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(62 + width / 2, seaLevel, 0)
  const positions = geometry.attributes.position
  const offshore = Array.from({ length: positions.count }, (_, i) => positions.getX(i) - cliffEdge(positions.getZ(i)) - shore)
  geometry.setAttribute('offshore', new T.Float32BufferAttribute(offshore, 1))
  const material = new T.ShaderMaterial({
    fog: false,
    uniforms: { time: { value: 0 }, haze: { value: new T.Color().setRGB(0.028, 0.012, 0.058) } },
    vertexShader: `attribute float offshore;
      varying float d; varying vec3 world;
      void main(){
        d=offshore;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `uniform float time; uniform vec3 haze;
      varying float d; varying vec3 world;
      float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec2 p=world.xz;
        // The bank still hints at turquoise; beyond the reef it is ink.
        vec3 col=mix(vec3(.0032,.034,.058),vec3(.001,.006,.024),smoothstep(2.,48.,d));
        float ripple=noise(p*.3+vec2(time*.22,time*.1))-noise(p*.75-vec2(time*.3,0.));
        col+=vec3(.004,.01,.026)*ripple;
        vec3 view=normalize(cameraPosition-world);
        col=mix(col,vec3(.028,.015,.066),pow(1.-max(view.y,0.),5.)*.75);
        float glint=noise(p*1.5+time*.55)*noise(p*1.1-time*.45);
        col+=vec3(.2,.26,.5)*smoothstep(.6,.82,glint)*.12;
        // Swell rolling in and the foam left at the waterline.
        float wobble=noise(vec2(world.z*.17,time*.14))*3.;
        float wave=sin((d+wobble)*.7+time*1.3);
        // Broken into patches, so no crest reads as a drawn line.
        float ragged=smoothstep(.2,.75,noise(p*.55+vec2(time*.35,0.)));
        float foam=smoothstep(.9,1.,wave)*(1.-smoothstep(3.,19.,d))*ragged;
        foam+=(1.-smoothstep(.2,2.,d+wobble*.5-.9*sin(time*.75)))*(.45+.55*ragged);
        col=mix(col,vec3(.06,.075,.15),clamp(foam,0.,1.)*.75);
        float far=length(cameraPosition-world);
        col=mix(col,haze,1.-exp(-pow(far*.0068,2.)));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  scene.add(new T.Mesh(geometry, material))
  return (time: number) => { material.uniforms.time.value = time }
}

// One serrated frond, 3.5 m long, arching out along +x.
function leaf(segments = 16) {
  const rib = (t: number) => new T.Vector3(t * 3.5, 1.1 * Math.sin(t * Math.PI * 0.85) - 1.5 * t * t, 0)
  const points: number[] = []
  for (let i = 1; i < segments; i++) {
    const t = i / segments
    const length = 0.95 * Math.sin(Math.PI * t) ** 0.5 + 0.15
    for (const side of [-1, 1]) {
      const tip = rib(t).add(new T.Vector3(0.45, -0.4 * length, side * length))
      points.push(...rib(t - 0.56 / segments).toArray(), ...rib(t + 0.56 / segments).toArray(), ...tip.toArray())
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  // A plain projection is enough for the leaf texture.
  geometry.setAttribute('uv', new T.Float32BufferAttribute(points.filter((_, i) => i % 3 !== 1).map((v) => v * 0.6), 2))
  geometry.computeVertexNormals()
  return geometry
}

// Low shrub: a rosette of small fronds.
function shrub(segments = 16) {
  const frond = leaf(segments).scale(0.36, 0.5, 0.55)
  const rosette = mergeGeometries(Array.from({ length: 10 }, (_, k) => frond.clone()
    .rotateZ([1, 0.65, 0.3][k % 3])
    .rotateY((k / 10) * Math.PI * 2)))
  frond.dispose()
  return rosette
}

// A craggy boulder. Corners that share a place move together, so no crack opens.
function boulder(detail = 1) {
  const geometry = new T.IcosahedronGeometry(1, detail)
  const positions = geometry.attributes.position
  const point = new T.Vector3()
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i)
    const jitter = Math.sin(point.x * 91.7 + point.y * 47.3 + point.z * 63.1) * 43758.5453
    point.multiplyScalar(0.72 + 0.5 * (jitter - Math.floor(jitter)))
    positions.setXYZ(i, point.x, point.y, point.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

// A leaning coconut palm: trunk, crown of serrated fronds and its nuts, as three shared geometries.
export function palm(simplified = false) {
  const curve = new T.CatmullRomCurve3([[0, -0.3, 0], [0.3, 2.2, 0], [0.95, 4.4, 0], [1.9, 6.3, 0]].map(([x, y, z]) => new T.Vector3(x, y, z)))
  const segments = simplified ? 7 : 14
  const sides = simplified ? 5 : 7
  const trunk = new T.TubeGeometry(curve, segments, 0.26, sides)
  const bark = trunk.attributes.position
  const point = new T.Vector3()
  for (let i = 0; i < bark.count; i++) {
    const t = Math.floor(i / (sides + 1)) / segments
    const centre = curve.getPointAt(t)
    point.fromBufferAttribute(bark, i).sub(centre).multiplyScalar(1 - 0.45 * t).add(centre)
    bark.setXYZ(i, point.x, point.y, point.z)
  }
  trunk.computeVertexNormals()

  const frond = leaf(simplified ? 6 : 16)
  const top = new T.Vector3(1.9, 6.3, 0)
  const crown = mergeGeometries(Array.from({ length: 11 }, (_, k) => frond.clone()
    .rotateZ([0.5, 0.05, -0.3][k % 3])
    .rotateY((k / 11) * Math.PI * 2)
    .translate(top.x, top.y, top.z)))
  frond.dispose()
  const nut = new T.IcosahedronGeometry(0.22, simplified ? 0 : 1)
  const nuts = mergeGeometries([0, 1, 2, 3].map((k) => nut.clone()
    .translate(top.x + Math.cos(k * 1.7) * 0.26, top.y - 0.3, top.z + Math.sin(k * 1.7) * 0.26)))
  nut.dispose()
  return { trunk, crown, nuts }
}

export function scatter(
  parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, matrices: T.Matrix4[], tints?: number[],
) {
  const mesh = new T.InstancedMesh(geometry, material, matrices.length)
  const color = new T.Color()
  matrices.forEach((matrix, i) => {
    mesh.setMatrixAt(i, matrix)
    if (tints) mesh.setColorAt(i, color.setHex(tints[i % tints.length]))
  })
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

// Three.js culls instanced meshes as a whole. Keep their bounds local to each part of the world.
export function scatterSectors(
  scene: T.Scene, geometry: T.BufferGeometry, material: T.Material, matrices: T.Matrix4[],
  options: { tints?: number[]; distance?: number; distantGeometry?: T.BufferGeometry; castShadow?: boolean } = {},
) {
  const cells = new Map<string, { x: number; z: number; matrices: T.Matrix4[]; tints: number[] }>()
  const point = new T.Vector3()
  const size = 16
  matrices.forEach((matrix, i) => {
    point.setFromMatrixPosition(matrix)
    const x = Math.floor(point.x / size)
    const z = Math.floor(point.z / size)
    const key = x + ':' + z
    let cell = cells.get(key)
    if (!cell) {
      cell = { x, z, matrices: [], tints: [] }
      cells.set(key, cell)
    }
    cell.matrices.push(matrix)
    if (options.tints) cell.tints.push(options.tints[i % options.tints.length])
  })
  for (const { x, z, matrices, tints } of cells.values()) {
    const colors = tints.length ? tints : undefined
    if (options.distance === undefined) {
      scatter(scene, geometry, material, matrices, colors).castShadow = options.castShadow ?? false
      continue
    }
    const level = new T.LOD()
    level.position.set((x + 0.5) * size, 0, (z + 0.5) * size)
    const local = matrices.map((matrix) => matrix.clone().setPosition(point.setFromMatrixPosition(matrix).sub(level.position)))
    level.addLevel(scatter(level, geometry, material, local, colors), 0)
    const distant = options.distantGeometry
      ? scatter(level, options.distantGeometry, material, local, colors)
      : new T.Object3D()
    level.addLevel(distant, options.distance, 0.12)
    distant.visible = false
    scene.add(level)
  }
}

export function coast(scene: T.Scene, maps: Maps, mobile: boolean) {
  const rand = random(1517)
  const object = new T.Object3D()
  function at(x: number, y: number, z: number, sx: number, sy: number, sz: number, ry: number, rz = 0) {
    object.position.set(x, y, z)
    object.rotation.set(0, ry, rz)
    object.scale.set(sx, sy, sz)
    object.updateMatrix()
    return object.matrix.clone()
  }

  const palms: T.Matrix4[] = []
  const plant = (x: number, z: number, size: number) =>
    // The trunk leans towards +x, which is where the sea is.
    palms.push(at(x, terrain(x, z), z, size, size, size, (rand() - 0.5) * 1.6))
  // Groves along the beach, denser than a row would be.
  for (let z = -100; z <= 100; z += 2.1) {
    // Thinner below the balcony, so the sand shows.
    const open = Math.abs(z - lookout.z) < 12
    if (!open || rand() < 0.25) plant(cliffEdge(z) + (open ? 11 : 6) + rand() * 7, z + rand() * 2, open ? 0.6 : 0.75 + rand() * 0.6)
  }
  // A few on the edge of the bluff frame the view, keeping the lookout open.
  for (const z of [-50, -22, -13, 25, 38, 47]) plant(cliffEdge(z) - 0.4, z, 0.7 + rand() * 0.25)
  const shapes = palm()
  const distant = mobile ? palm(true) : undefined
  scatterSectors(scene, shapes.trunk, new T.MeshStandardMaterial({ ...maps('bark'), color: 0xc9a478 }), palms, distant ? { distance: 22, distantGeometry: distant.trunk } : {})
  scatterSectors(scene, shapes.crown, new T.MeshStandardMaterial({ ...maps('leaf'), color: 0x74b85c, side: T.DoubleSide, flatShading: true }), palms, distant ? { distance: 22, distantGeometry: distant.crown } : {})
  scatterSectors(scene, shapes.nuts, new T.MeshStandardMaterial({ color: 0x6b5526, roughness: 0.9 }), palms, distant ? { distance: 22, distantGeometry: distant.nuts } : {})

  const rocks: T.Matrix4[] = []
  for (let i = 0; i < 900; i++) {
    const z = -110 + rand() * 220
    const over = 0.6 + rand() * 4.8
    const x = cliffEdge(z) + over
    // Small near the lip, so that nothing rises above the walk.
    const size = (0.45 + rand() ** 2 * 1.5) * Math.min(1, 0.35 + over / 4)
    rocks.push(at(x, terrain(x, z) - size * 0.2, z, size * 0.8, size * (0.6 + rand() * 0.7), size, rand() * 6, rand() * 0.6))
  }
  // The rock pillar that carries the balcony.
  for (let y = -9.4; y < -1.2; y += 0.9) {
    for (const z of [2.2, 4, 5.8]) rocks.push(at(50 + rand() * 1.2, y, z + rand() - 0.5, 1.5, 0.9, 1.4, rand() * 6))
  }
  // Loose boulders where the swell breaks.
  for (let i = 0; i < 26; i++) {
    const z = -80 + rand() * 160
    const size = 0.4 + rand() * 1.3
    rocks.push(at(cliffEdge(z) + shore + rand() * 6 - 1, seaLevel - size * 0.15, z, size, size * 0.6, size, rand() * 6))
  }
  const limestone = new T.MeshStandardMaterial({ ...maps('stucco'), flatShading: true })
  scatterSectors(scene, boulder(), limestone, rocks, { tints: [0xc3b797, 0x958e78, 0xd3c9ac], ...(mobile ? { distance: 30, distantGeometry: boulder(0) } : {}) })

  const bushes: T.Matrix4[] = []
  for (let i = 0; i < 900; i++) {
    const z = -110 + rand() * 220
    const over = 0.8 + rand() * 9
    const x = cliffEdge(z) + over
    const size = (0.6 + rand() * 0.8) * Math.min(1, 0.45 + over / 5)
    bushes.push(at(x, terrain(x, z) + 0.1, z, size, size, size, rand() * 6))
  }
  const leaves = new T.MeshStandardMaterial({ ...maps('leaf'), side: T.DoubleSide, flatShading: true })
  scatterSectors(scene, shrub(mobile ? 10 : 16), leaves, bushes, {
    tints: [0x6fb060, 0x8fc06a, 0x4a8f66, 0xa8c062],
    distance: mobile ? 24 : 48,
    distantGeometry: shrub(6),
  })

  // Low dry-stone parapet: the visitor stops here and looks down.
  const stones: T.Matrix4[] = []
  const block = (x: number, z: number) => {
    const tall = 0.42 + rand() * 0.28
    stones.push(at(x, tall / 2 - 0.05, z, 0.62, tall, 0.66, (rand() - 0.5) * 0.3))
  }
  for (let z = -61; z <= 56; z += 0.72) if (z < balcony.minZ || z > balcony.maxZ) block(parapet, z)
  // Around the three open sides of the balcony.
  for (let x = parapet; x <= balcony.maxX - 0.3; x += 0.72) {
    block(x, balcony.minZ + 0.2)
    block(x, balcony.maxZ - 0.2)
  }
  for (let z = balcony.minZ + 0.9; z < balcony.maxZ - 0.5; z += 0.72) block(balcony.maxX - 0.3, z)
  const pale = new T.MeshStandardMaterial({ ...maps('stucco'), color: 0xcfc3a3 })
  scatterSectors(scene, new T.BoxGeometry(1, 1, 1), pale, stones)
  const deck = new T.Mesh(new T.BoxGeometry(balcony.maxX - balcony.minX, 0.9, balcony.maxZ - balcony.minZ), pale)
  deck.position.set((balcony.minX + balcony.maxX) / 2, -0.45, (balcony.minZ + balcony.maxZ) / 2)
  deck.receiveShadow = true
  scene.add(deck)

  return sea(scene)
}
