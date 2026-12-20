// World coordinates for escaleras.glb after scaling. The treads are narrower
// than the landing. The back of the landing meets the terrace at z = -5.
export const stairs = {
  width: 5.1,
  height: 1.55,
  bottom: -0.04,
  back: -5,
  front: -1,
  treadHalfWidth: 1.47,
  landingFront: -2.41,
}

export const playerRadius = 0.32
const landingHeight = stairs.bottom + stairs.height
const treads = [
  [stairs.front, 0.52],
  [-1.476, 1.025],
  [-1.941, landingHeight],
] as const

// Start lifting as the leading foot reaches a riser. Each tread has a flat
// section and the entire landing stays at the same height in both directions.
export function floor(x: number, z: number) {
  if (z <= stairs.back) return 1.5
  if (Math.abs(x) > stairs.width / 2) return 0
  if (z <= stairs.landingFront) return landingHeight
  if (Math.abs(x) > stairs.treadHalfWidth) return 0

  let height = 0
  for (const [edge, top] of treads) {
    if (z > edge) {
      const fraction = Math.max(0, 1 - (z - edge) / playerRadius)
      return height + (top - height) * fraction
    }
    height = top
  }
  return height
}

// Leave room for the player's capsule on both sides of each exposed edge.
// A clear half-width at the middle connects all levels without a height jump.
export function walkable(x: number, z: number) {
  const side = Math.abs(x)
  if (z <= stairs.back - playerRadius || z >= stairs.front + playerRadius) return true
  if (side <= stairs.treadHalfWidth - playerRadius) return true
  if (side <= stairs.width / 2 - playerRadius && z <= stairs.landingFront - playerRadius) return true
  if (side >= stairs.width / 2 + playerRadius && z >= stairs.back + playerRadius) return true
  return side >= stairs.treadHalfWidth + playerRadius && z >= stairs.landingFront + playerRadius
}
