import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { alias, approach, type Explorer } from '../network/presence'
import type { Location } from '../progress/journey'
import { createLocomotion } from './locomotion'
import type { createJungle } from './jungle'

function nameplate(id: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 88
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#042735ed'
  ctx.strokeStyle = '#92daff'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(3, 3, 378, 82, 40)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#72ceff'
  ctx.beginPath()
  ctx.arc(42, 44, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f3fbff'
  ctx.font = 'bold 36px system-ui'
  ctx.textAlign = 'center'
  ctx.fillText(alias(id), 208, 56, 280)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const label = new T.Sprite(new T.SpriteMaterial({ map, toneMapped: false, depthWrite: false }))
  label.position.y = 2.55
  return label
}

function releaseRig(root: T.Object3D) {
  const rigs = new Set<T.Skeleton>()
  root.traverse((child) => {
    if (child instanceof T.SkinnedMesh) rigs.add(child.skeleton)
  })
  rigs.forEach((rig) => rig.dispose())
}

export function createCompanions(source: T.Group, clips: T.AnimationClip[]) {
  // Preserve the rest pose before the local player's first animation frame.
  // Skeletons belong to each clone; geometry and materials belong to the GLB.
  const template = clone(source)
  function spawn(peer: Explorer) {
    const group = new T.Group()
    const body = clone(template)
    const label = nameplate(peer.id)
    group.add(body, label)
    const motion = createLocomotion(body, clips)
    motion.reset(peer.yaw)
    return {
      group,
      body,
      label,
      motion,
      current: { ...peer },
      dispose() {
        group.removeFromParent()
        motion.dispose()
        releaseRig(body)
        label.material.map?.dispose()
        label.material.dispose()
      },
    }
  }
  const actors = new Map<number, ReturnType<typeof spawn>>()
  function clear() {
    actors.forEach((actor) => actor.dispose())
    actors.clear()
  }
  function update(
    forest: ReturnType<typeof createJungle>,
    others: Explorer[],
    here: Location,
    local: T.Vector3,
    dt: number,
  ) {
    for (const [id, actor] of actors) {
      if (!others.some((peer) => peer.id === id)) {
        actor.dispose()
        actors.delete(id)
      }
    }
    for (const peer of others) {
      const distance = Math.hypot(peer.x - here.x, peer.z - here.z)
      let actor = actors.get(peer.id)
      if (distance > forest.far) {
        if (actor) actor.group.visible = false
        continue
      }
      if (!actor) {
        actor = spawn(peer)
        actors.set(peer.id, actor)
        forest.scene.add(actor.group)
      }
      const { current, group, body, motion, label } = actor
      group.visible = true
      const moved = approach(current, peer, dt)
      // Interpolate in world coordinates before shifting into the local sector.
      const x = local.x + (current.x - here.x),
        z = local.z + (current.z - here.z)
      group.position.set(x, forest.height(x, z), z)
      group.rotation.y = current.yaw
      body.visible = distance > 0.45
      label.scale.setScalar(T.MathUtils.clamp((distance + 4) / 7, 0.8, 2.4)).multiply(labelSize)
      motion.update(dt, moved, group.position, current.yaw, forest.height)
    }
  }
  const labelSize = new T.Vector3(1.55, 0.355, 1)
  return {
    update,
    clear,
    dispose() {
      clear()
      releaseRig(template)
    },
  }
}
