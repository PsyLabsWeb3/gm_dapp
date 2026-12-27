import {
  AnimationMixer,
  Euler,
  LoopOnce,
  MathUtils,
  Quaternion,
  Vector3,
  type AnimationClip,
  type Object3D,
} from 'three'

const { clamp, damp, lerp, smoothstep } = MathUtils
export const walkSpeed = 3.05
export const runSpeed = 5.4
const fullWalkStride = 1.79
const fullRunStride = 2.78
const tau = Math.PI * 2
const rollAxis = new Vector3(1, 0, 0)
type Floor = (x: number, z: number) => number

// All distances are in scene units. Z points forward in Kukulcán's bind pose.
// Advance the sole backwards at the player's actual speed while it bears weight.
// The free leg recovers the whole stride during its swing.
function footstep(phase: number, stride: number, run: number, amount: number, steep: number) {
  const stance = lerp(0.518, 0.297, run)
  const swing = clamp((phase - stance) / (1 - stance), 0, 1)
  const heel = 1 - smoothstep(phase, 0, stance * 0.25)
  const push = smoothstep(phase, stance * 0.54, stance + 0.055) * (1 - smoothstep(swing, 0.09, 0.63))
  const land = smoothstep(swing, 0.64, 0.96)
  const pitch = (lerp(0.63, 0.94, run) * push - lerp(0.235, 0.145, run) * (heel + land)) * amount
  const lift = Math.sin(Math.PI * swing) ** 2
  // The boot pivots about its heel or toe, not the ankle.
  const pivot = pitch < 0 ? -0.1 : 0.202
  const ankle = 0.119
  return {
    z:
      stride * (stance * 0.5 - phase + smoothstep(swing, 0, 1)) -
      0.037 * amount +
      ankle * Math.sin(pitch) +
      pivot * (1 - Math.cos(pitch)),
    y:
      ankle * Math.cos(pitch) +
      pivot * Math.sin(pitch) +
      lift * (lerp(0.128, 0.275, run) + 0.095 * steep) * amount,
    pitch,
  }
}

export function createLocomotion(model: Object3D, clips: AnimationClip[]) {
  const hip = model.getObjectByName('hip')!
  // Sample authored actions on a skeleton only. Procedural offsets must never
  // feed back into the mixer's cached tracks or accumulate between frames.
  const pose = hip.clone()
  const mixer = new AnimationMixer(pose)
  const idle = mixer.clipAction(clips.find((c) => c.name === 'Idle')!).play()
  const interact = mixer.clipAction(clips.find((c) => c.name === 'Interact')!).setLoop(LoopOnce, 1)
  interact.clampWhenFinished = true
  const euler = new Euler(),
    q = new Quaternion()
  function joint(name: string) {
    const bone = hip.getObjectByName(name)!
    const base = pose.getObjectByName(name)!
    // Build rest transforms in character space, independent of the camera and player yaw.
    const parent = new Quaternion()
    for (let node = bone.parent; node && node !== hip.parent; node = node.parent)
      parent.premultiply(node.quaternion)
    const rest = parent.clone().multiply(bone.quaternion)
    const inverse = parent.invert()
    return {
      bone,
      rest,
      rotate(weight: number, x: number, y = 0, z = 0) {
        q.setFromEuler(euler.set(x, y, z))
          .premultiply(inverse)
          .multiply(rest)
        bone.quaternion.copy(base.quaternion).slerp(q, weight)
      },
    }
  }
  const pelvis = joint('hip'),
    spine = joint('chest'),
    head = joint('head')
  const tail = [0, 1, 2, 3].map((i) => joint('tail' + i))
  function limbs(side: 'L' | 'R', sign: number) {
    const thigh = joint('leg' + side),
      shin = joint('shin' + side),
      foot = joint('foot' + side)
    const a = shin.bone.position.length(),
      b = foot.bone.position.length()
    const axisA = shin.bone.position.clone().normalize().applyQuaternion(thigh.rest)
    const axisB = foot.bone.position.clone().normalize().applyQuaternion(shin.rest)
    return {
      sign,
      arm: joint('upper' + side),
      elbow: joint('lower' + side),
      thigh,
      shin,
      foot,
      a,
      b,
      axisA,
      axisB,
      ankle: new Vector3(),
      origin: new Vector3(),
      pitch: 0,
    }
  }
  const legs = [limbs('L', 1), limbs('R', -1)]
  const axis = new Vector3(),
    bend = new Vector3(),
    knee = new Vector3()
  const upper = new Quaternion(),
    lower = new Quaternion()
  function solve(leg: (typeof legs)[number]) {
    const { a, b, thigh, shin, foot, axisA, axisB, origin, ankle } = leg
    // Two-link inverse kinematics. Project the forward knee pole onto
    // the plane perpendicular to the hip-to-ankle line.
    // Keep a slight knee bend as the free foot reaches forward. A soft
    // approach to full extension prevents a snap just before heel strike.
    const maxZ = Math.sqrt(
      Math.max(0.0001, (a + b - 0.004) ** 2 - (ankle.y - origin.y) ** 2 - (ankle.x - origin.x) ** 2),
    )
    const dz = ankle.z - origin.z
    const excess = Math.abs(dz) - maxZ + 0.06
    if (excess > 0) ankle.z -= Math.sign(dz) * (excess - 0.06 * (1 - Math.exp(-excess / 0.06)))
    axis.subVectors(ankle, origin)
    const d = clamp(axis.length(), Math.abs(a - b) + 0.001, a + b - 0.0001)
    axis.normalize()
    const along = (a * a - b * b + d * d) / (2 * d)
    bend.set(0.075 * leg.sign, 0, 1)
    bend.addScaledVector(axis, -bend.dot(axis)).normalize()
    knee
      .copy(origin)
      .addScaledVector(axis, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)))
    upper.setFromUnitVectors(axisA, axis.subVectors(knee, origin).normalize()).multiply(thigh.rest)
    lower.setFromUnitVectors(axisB, axis.subVectors(ankle, knee).normalize()).multiply(shin.rest)
    thigh.bone.quaternion.copy(hip.quaternion).invert().multiply(upper)
    shin.bone.quaternion.copy(upper).invert().multiply(lower)
    foot.bone.quaternion
      .copy(lower)
      .invert()
      .multiply(q.setFromAxisAngle(rollAxis, leg.pitch))
      .multiply(foot.rest)
  }

  let phase = 0.26,
    weight = 0,
    run = 0,
    walkStride = fullWalkStride,
    steep = 0,
    turn = 0,
    previousYaw = 0
  function reset(yaw: number) {
    phase = 0.26
    weight = run = steep = turn = 0
    previousYaw = yaw
    walkStride = fullWalkStride
    interact.stop()
    idle.reset().play()
  }

  function update(dt: number, distance: number, position: Vector3, yaw: number, height: Floor) {
    const speed = dt > 0 ? distance / dt : 0
    const moving = smoothstep(speed, 0.03, 0.48)
    weight = damp(weight, moving, moving > weight ? 20 : 15, dt)
    // During braking, ease out the current pose instead of snapping to
    // the shortest stride as soon as the joystick returns to center.
    if (speed > 0.03) {
      run = damp(run, smoothstep(speed, walkSpeed, runSpeed), 14, dt)
      walkStride = damp(walkStride, lerp(0.72, fullWalkStride, smoothstep(speed, 0, walkSpeed)), 18, dt)
    } else if (weight < 0.01) run = 0
    const delta = yaw - previousYaw
    turn = damp(turn, clamp(Math.atan2(Math.sin(delta), Math.cos(delta)) / (6 * dt || 1), -1, 1), 9, dt)
    previousYaw = yaw
    // Sample ahead of the toes so the next step shortens before a steep rise.
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const rise =
      height(position.x + 0.55 * sin, position.z + 0.55 * cos) -
      height(position.x - 0.3 * sin, position.z - 0.3 * cos)
    steep = damp(steep, smoothstep(Math.abs(rise), 0.21, 0.48), 22, dt)
    const stride = lerp(walkStride, fullRunStride, run) * (1 - lerp(0.34, 0.18, run) * steep)
    phase = (phase + distance / stride) % 1
    const t = phase * tau
    const amount = weight * lerp(0.36, 1, walkStride / fullWalkStride)
    const extent = stride * weight
    const swing = Math.cos(t - 0.1)
    const sway = Math.sin(t)
    const bob = Math.cos(t * 2)
    const action = interact.isRunning()
      ? Math.min(1, interact.time * 12 + 0.1, (interact.getClip().duration - interact.time) * 10)
      : 0
    idle.weight = 1 - action
    interact.weight = action
    mixer.update(dt)

    hip.position.copy(pose.position)
    hip.position.x += 0.032 * sway * amount
    hip.position.y = lerp(
      0.81 + (pose.position.y - 0.828) * 0.36,
      lerp(0.767 - 0.031 * bob, 0.756 + 0.056 * Math.cos(2 * t + 1.61), run),
      amount,
    )
    pelvis.rotate(amount, 0, -0.135 * swing, 0.042 * Math.cos(t - 0.84))
    spine.rotate(
      amount,
      0.075 + 0.16 * run + 0.09 * steep,
      0.3 * swing,
      -0.071 * Math.cos(t - 0.84) - 0.12 * turn,
    )
    head.rotate(amount, -0.055 - 0.12 * run, -0.13 * swing, 0.024 * sway + 0.07 * turn)
    tail.forEach((joint, i) =>
      joint.rotate(
        amount,
        0.024 + 0.032 * run + 0.017 * Math.sin(2 * t - i * 0.78),
        0.034 + 0.108 * Math.sin(t - 0.7 * i) - 0.11 * turn,
        0,
      ),
    )

    for (const leg of legs) {
      const { sign, origin, ankle } = leg
      const reach = sign * Math.cos(t - 0.27)
      leg.arm.rotate(amount, lerp(0.425, 0.745, run) * reach + 0.06, 0, -sign * (0.58 + 0.05 * run))
      leg.elbow.rotate(
        amount,
        -0.23 - 0.68 * run + 0.1 * reach,
        -sign * (0.065 + 0.265 * run),
        -sign * (0.125 + 0.1 * run),
      )
      const step = footstep((phase + (sign < 0 ? 0.5 : 0)) % 1, extent, run, amount, steep)
      const x = sign * lerp(0.166, 0.114, amount),
        z = step.z
      const wx = position.x + x * cos + z * sin,
        wz = position.z - x * sin + z * cos
      const ground = height(wx, wz) - position.y
      const slope =
        (height(wx - 0.11 * sin, wz - 0.11 * cos) - height(wx + 0.11 * sin, wz + 0.11 * cos)) / 0.22
      leg.pitch = step.pitch + clamp(Math.atan(slope), -0.38, 0.38)
      ankle.set(x, step.y + clamp(ground, -0.22, 0.39), z)
      origin.copy(leg.thigh.bone.position).applyQuaternion(hip.quaternion)
      origin.x += hip.position.x
      origin.z += hip.position.z
      // Let the pelvis yield at heel strike instead of stretching a planted leg.
      const maxHeight = ankle.y + leg.a + leg.b - 0.009 - origin.y
      hip.position.y = Math.max(0.63, Math.min(hip.position.y, maxHeight))
    }
    for (const leg of legs) {
      leg.origin.y += hip.position.y
      solve(leg)
    }
  }
  return {
    get phase() {
      return phase
    },
    update,
    reset,
    interact() {
      interact.reset().play()
    },
    dispose() {
      mixer.stopAllAction()
    },
  }
}
