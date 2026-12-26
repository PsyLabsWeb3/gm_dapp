import * as T from 'three'

// A luminous spiral, two engraved rings and orbiting sparks share a vertical plane.
export function createPortal() {
  const group = new T.Group()
  group.position.set(0, 1.78, 0.85)
  const core = new T.Mesh(
    new T.CircleGeometry(1.73, 80),
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p; uniform float time;
      void main(){
        float r=length(p),a=atan(p.y,p.x),t=time*.75;
        float w=sin(5.*a+13.*r+t+sin(4.*a-t)*.9);
        float f=.5+.5*sin(23.*r+3.*a+t*2.+w*1.9);
        float edge=pow(r,4.);
        vec3 col=mix(vec3(.002,.042,.09),vec3(.01,.64,.51),r*r+.16*w);
        col+=vec3(.22,1.,.87)*(f*f*.54*r+edge*.63+exp(-r*10.)*.8);
        col+=vec3(1.,.84,.25)*pow(f,18.)*edge;
        gl_FragColor=vec4(col,.84+.15*r);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  group.add(core)
  const gold = new T.MeshBasicMaterial({ color: 0xffd579, toneMapped: false })
  const jade = new T.MeshBasicMaterial({ color: 0xb5fff1, toneMapped: false })
  for (const r of [1.65, 1.77, 1.94]) {
    group.add(new T.Mesh(new T.TorusGeometry(r, r === 1.77 ? 0.033 : 0.012, 6, 96), r === 1.65 ? jade : gold))
  }
  const marks = new T.InstancedMesh(new T.OctahedronGeometry(), gold, 48)
  const o = new T.Object3D()
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24
    o.position.set(1.855 * Math.cos(a), 1.855 * Math.sin(a), 0)
    o.rotation.z = a
    o.scale.set(i % 6 === 0 ? 0.16 : 0.054, i % 6 === 0 ? 0.089 : 0.026, 0.043)
    o.updateMatrix()
    marks.setMatrixAt(i, o.matrix)
  }
  const sparks = new T.BufferGeometry()
  const dust = new Float32Array(3 * 138)
  for (let i = 0; i < 138; i++) {
    const a = i * 2.4,
      r = 1.94 + 0.42 * Math.sin(i * 32)
    dust.set([r * Math.cos(a), r * Math.sin(a), Math.sin(i * 8) * 0.55], 3 * i)
  }
  sparks.setAttribute('position', new T.BufferAttribute(dust, 3))
  const cloud = new T.Points(
    sparks,
    new T.PointsMaterial({
      size: 0.04,
      color: 0xffe197,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  const glow = new T.PointLight(0x25ffd9, 16, 6)
  glow.position.z = 0.9
  group.add(marks, cloud, glow)
  group.visible = false
  return {
    group,
    animate(t: number) {
      core.material.uniforms.time.value = t
      marks.rotation.z = t * 0.16
      cloud.rotation.z = -t * 0.38
      glow.intensity = 18 + 4 * Math.sin(2 * t)
    },
  }
}
