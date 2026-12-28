// What is built, as turned boxes, so that nothing that grows runs through a wall, a roof or a floor.
import * as T from 'three'

// `box` is in the structure's own coordinates, before turning it by `turn` about its position.
export type Solid = { x: number; y: number; z: number; turn: number; box: T.Box3 }

const local = new T.Vector3()

// Whether a ball of this radius touches anything built.
export function touches(solids: readonly Solid[], x: number, y: number, z: number, radius: number) {
  return solids.some((solid) => {
    const dx = x - solid.x
    const dz = z - solid.z
    const sin = Math.sin(solid.turn)
    const cos = Math.cos(solid.turn)
    local.set(dx * cos - dz * sin, y - solid.y, dx * sin + dz * cos)
    return solid.box.distanceToPoint(local) < radius
  })
}
