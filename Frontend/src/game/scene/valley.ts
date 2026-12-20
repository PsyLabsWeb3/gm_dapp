import * as T from 'three'

// A repeatable skyline and foliage. All the leaves share a single draw call.
export function valley(scene: T.Scene) {
  let seed = 81
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  scene.fog = new T.FogExp2(0xffd199, 0.028)
  const sky = new T.Mesh(
    new T.SphereGeometry(140, 32, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 v;
    void main(){
      vec3 d=normalize(v);
      float h=max(0.,d.y);
      vec3 col=mix(vec3(1.,.57,.28),vec3(.12,.49,.56),smoothstep(.01,.43,h));
      col=mix(col,vec3(.018,.12,.23),smoothstep(.36,.89,h));
      float r=distance(d,normalize(vec3(-.32,.24,-1.)));
      col+=vec3(1.,.72,.29)*(.33*exp(-4.*r)+.67*exp(-16.*r)+2.*(1.-smoothstep(.054,.056,r)));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  scene.add(sky)
  const ground = new T.Mesh(new T.CircleGeometry(75, 72), new T.MeshStandardMaterial({ color: 0x445734 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.09
  ground.receiveShadow = true
  scene.add(ground)
  const obj = new T.Object3D()
  const hills = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true }),
    160,
  )
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.11, 0.24, 1, 7),
    new T.MeshStandardMaterial({ color: 0x513821 }),
    80,
  )
  const leaves = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshStandardMaterial({ flatShading: true }),
    3200,
  )
  const color = new T.Color()
  let count = 0
  function leaf(x: number, y: number, z: number, a: number, l: number, tilt: number) {
    obj.position.set(x + Math.sin(a) * l * 0.78, y + Math.sin(tilt) * l * 0.85, z + Math.cos(a) * l * 0.78)
    obj.rotation.set(-tilt, a, rand() * 0.5, 'YXZ')
    obj.scale.set(l * 0.21, l * 0.067, l)
    obj.updateMatrix()
    leaves.setMatrixAt(count, obj.matrix)
    leaves.setColorAt(
      count++,
      color.setHSL(0.21 + rand() * 0.16, 0.37 + rand() * 0.4, 0.18 + rand() * 0.24),
    )
  }
  let trees = 0
  for (let i = 0; i < 160; i++) {
    const a = i * 2.4,
      r = i < 65 ? 43 + rand() * 26 : 21 + rand() * 7
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r
    const s = i < 65 ? 6 + rand() * 7 : 2 + rand() * 2.6
    obj.position.set(x, -1, z)
    obj.scale.set(s, s * (0.42 + rand() * 0.86), s)
    obj.rotation.set(0, a, 0.18)
    obj.updateMatrix()
    hills.setMatrixAt(i, obj.matrix)
    hills.setColorAt(i, color.setHSL(0.32 + rand() * 0.2, 0.28, 0.12 + rand() * 0.15))
    if (i < 80) {
      const h = 4 + rand() * 6,
        d = 19 + rand() * 5
      const X = Math.sin(a) * d,
        Z = Math.cos(a) * d
      if (Z < 0 && Math.abs(X) < 11) continue
      obj.position.set(X, h / 2, Z)
      obj.scale.set(1, h, 1)
      obj.rotation.set(0, 0, 0)
      obj.updateMatrix()
      trunks.setMatrixAt(trees++, obj.matrix)
      for (let j = 0; j < 18; j++) leaf(X, h, Z, a + j * 2.4, 1.4 + rand() * 1.4, rand() - 0.62)
    }
  }
  for (let i = 0; i < 170; i++) {
    const a = i * 2.4,
      r = 15.4 + rand() * 2
    const x = r * Math.sin(a),
      z = r * Math.cos(a)
    if ((z < -5 && Math.abs(x) < 8) || (Math.abs(x) < 13 && Math.abs(z) < 13)) continue
    for (let j = 0; j < 10; j++) leaf(x, z < -5 ? 1.5 : 0, z, j * 2.4, 0.3 + rand() * 0.74, rand() * 1.25)
  }
  trunks.count = trees
  leaves.count = count
  const bushes = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true }),
    330,
  )
  for (let i = 0; i < 330; i++) {
    const a = i * 2.4,
      d = 16 + rand() * 5
    const x = d * Math.sin(a),
      z = d * Math.cos(a)
    const h = z < 0 && Math.abs(x) < 11 ? 0.7 : 1.1 + rand() * 3.4
    obj.position.set(x, h * 0.53, z)
    obj.scale.set(1.7, h * 0.77, 1.62)
    obj.rotation.set(0.18, a, 0.1)
    obj.updateMatrix()
    bushes.setMatrixAt(i, obj.matrix)
    bushes.setColorAt(i, color.setHSL(0.31 + rand() * 0.11, 0.36 + rand() * 0.34, 0.13 + rand() * 0.19))
  }
  scene.add(hills, trunks, leaves, bushes)
  const dust = new Float32Array(420 * 3)
  for (let i = 0; i < dust.length; i += 3) {
    dust[i] = rand() * 29 - 14.5
    dust[i + 1] = rand() * 6
    dust[i + 2] = rand() * 29 - 14.5
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(dust, 3))
  const motes = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xffdb74,
      size: 0.026,
      transparent: true,
      opacity: 0.76,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  scene.add(motes)
  return motes
}
