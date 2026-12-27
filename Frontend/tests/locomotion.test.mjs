import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MeshBasicMaterial, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { createLocomotion, runSpeed, walkSpeed } from '../src/game/scene/locomotion.ts'
import { floor } from '../src/game/scene/terrain.ts'

// Exercise the shipped skeleton, clips and skinned boots without decoding textures in Node.
const file = readFileSync(new URL('../public/game/kukulcan/kukulcan.glb', import.meta.url))
const loader = new GLTFLoader().register(() => ({
  name: 'Untextured',
  loadMaterial: async () => new MeshBasicMaterial(),
}))
const { scene, animations } = await loader.parseAsync(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
  '',
)
const flat = () => 0
function actor() {
  const model = clone(scene)
  const motion = createLocomotion(model, animations)
  const position = new Vector3()
  const bone = (name) => model.getObjectByName(name)
  function advance(speed, dt, yaw = 0, height = flat) {
    const distance = speed * dt
    position.x += Math.sin(yaw) * distance
    position.z += Math.cos(yaw) * distance
    position.y = height(position.x, position.z)
    motion.update(dt, distance, position, yaw, height)
    model.updateMatrixWorld(true)
  }
  return { motion, advance, position, bone }
}

test('Las dos botas se apoyan sin patinar y se levantan al dar el siguiente paso', () => {
  for (const speed of [walkSpeed, runSpeed]) {
    const { advance, motion, bone, position } = actor()
    const boots = bone('botas_low')
    const vertices = boots.geometry.attributes.position
    const v = new Vector3()
    for (let i = 0; i < 90; i++) advance(speed, 1 / 60)
    for (const side of ['L', 'R']) {
      const sole = Array.from({ length: vertices.count }, (_, i) => i).filter(
        (i) => vertices.getY(i) < 0.016 && (side === 'L' ? vertices.getX(i) > 0 : vertices.getX(i) < 0),
      )
      assert.ok(sole.length)
      const contact = []
      let clearance = 0
      // Compare ankle positions only during flat contact, after the heel pivot.
      const start = speed === walkSpeed ? 0.135 : 0.085
      for (let i = 0; i < 150; i++) {
        advance(speed, 1 / 240)
        const phase = (motion.phase + (side === 'L' ? 0 : 0.5)) % 1
        const y = Math.min(...sole.map((i) => boots.getVertexPosition(i, v).y))
        clearance = Math.max(clearance, y)
        if (phase >= start && phase <= start + 0.068) {
          assert.ok(Math.abs(y) < 0.004, 'La suela debe tocar el suelo')
          contact.push(bone('foot' + side).getWorldPosition(v).z + position.z)
          if (contact.length === 6) break
        }
      }
      assert.equal(contact.length, 6)
      assert.ok(Math.max(...contact) - Math.min(...contact) < 0.005, 'El pie de apoyo se desliza')
      assert.ok(clearance > 0.08)
    }
  }
})

test('A igual distancia los pasos coinciden a 30, 60 y 120 fotogramas por segundo', () => {
  const phases = [30, 60, 120].map((fps) => {
    const { motion, advance } = actor()
    for (let i = 0; i < fps; i++) advance(walkSpeed, 1 / fps)
    return motion.phase
  })
  assert.ok(Math.max(...phases) - Math.min(...phases) < 1e-8)
})

test('Al bloquearse o soltar el joystick se detiene el ciclo y vuelven a apoyarse ambos pies', () => {
  const { motion, advance, bone } = actor()
  for (const speed of [0.4, walkSpeed, runSpeed]) {
    for (let i = 0; i < 35; i++) advance(speed, 1 / 60)
    const phase = motion.phase
    for (let i = 0; i < 60; i++) advance(0, 1 / 60)
    assert.equal(motion.phase, phase)
    for (const foot of ['footL', 'footR']) {
      const v = bone(foot).getWorldPosition(new Vector3())
      assert.ok(Math.abs(v.y - 0.119) < 0.002 && Math.abs(v.z) < 0.002)
    }
  }
})

test('La pose se adapta al desnivel y se recupera tras interactuar y cambiar de nivel', () => {
  const { advance, motion, bone, position } = actor()
  const at = (name) => bone(name).getWorldPosition(new Vector3())
  const slope = (x, z) => 0.24 * x + 0.05 * z
  advance(0, 1 / 60, 0, slope)
  assert.ok(at('footL').y - at('footR').y > 0.07)
  const chest = bone('chest').quaternion.clone()
  motion.interact()
  for (let i = 0; i < 22; i++) advance(0, 1 / 60, 0, slope)
  assert.ok(chest.angleTo(bone('chest').quaternion) > 0.05)
  motion.reset(Math.PI)
  position.set(0, 0, 0)
  for (let i = 0; i < 90; i++) {
    advance(walkSpeed, 1 / 60, Math.PI, floor)
    for (const part of ['shinL', 'shinR', 'footL', 'footR', 'head', 'tail3']) {
      assert.ok(at(part).toArray().every(Number.isFinite))
    }
  }
  assert.equal(position.y, 1.51)
  motion.dispose()
})
