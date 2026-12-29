// Sounds that belong to a place: they swell as the visitor gets close and fade on the way out.

// The sea is not a spot: it lies to the east and is never entirely out of earshot.
export type Source = 'fire' | 'forge' | 'coins' | 'sea'
export type Spot = { kind: Exclude<Source, 'sea'>; x: number; z: number }
export type Heard = Record<Source, { level: number; pan: number }>

// Meters at which each one can no longer be heard.
export const range: Record<Spot['kind'], number> = { fire: 10, forge: 14, coins: 10 }

// Only the closest spot of each kind counts. `yaw` is where the visitor looks, to place it left or right.
export function hear(x: number, z: number, yaw: number, spots: readonly Spot[]): Heard {
  // Faint across the city, full on the bluff.
  const shore = Math.max(0, Math.min(1, (x + 8) / 55))
  const heard: Heard = {
    fire: { level: 0, pan: 0 },
    forge: { level: 0, pan: 0 },
    coins: { level: 0, pan: 0 },
    sea: { level: 0.1 + 0.9 * shore ** 2, pan: Math.cos(yaw) * 0.55 },
  }
  for (const spot of spots) {
    const dx = spot.x - x
    const dz = spot.z - z
    const distance = Math.hypot(dx, dz)
    const level = Math.max(0, 1 - distance / range[spot.kind]) ** 2
    if (level <= heard[spot.kind].level) continue
    const right = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / (distance || 1)
    heard[spot.kind] = { level, pan: right * 0.8 }
  }
  return heard
}

const volume: Record<Source, number> = { fire: 2, forge: 0.9, coins: 0.8, sea: 1.3 }

// Each place is a short loop computed once; walking around only moves its volume and direction.
export function places(context: BaseAudioContext, out: AudioNode) {
  // These ambience loops have no useful content above 12 kHz. The context resamples on playback.
  const rate = Math.min(context.sampleRate, 24000)

  function loop(seconds: number, fill: (data: Float32Array) => void) {
    const buffer = context.createBuffer(1, Math.round(rate * seconds), rate)
    fill(buffer.getChannelData(0))
    return buffer
  }

  // Adds a struck sound: a few ringing partials over a very short burst of noise.
  function strike(data: Float32Array, at: number, partials: readonly (readonly [number, number, number])[], click: number) {
    const start = Math.round(at * rate)
    for (let i = 0; i < rate * 0.4 && start + i < data.length; i++) {
      const time = i / rate
      let value = (Math.random() * 2 - 1) * click * Math.exp(-time / 0.003)
      for (const [frequency, peak, decay] of partials) value += Math.sin(2 * Math.PI * frequency * time) * peak * Math.exp(-time / decay)
      data[start + i] += value
    }
  }

  const buffers: Record<Source, AudioBuffer> = {
    // Two waves, eight seconds apart: the water gathers, breaks into foam and draws back.
    sea: loop(16, (data) => {
      let deep = 0
      let foam = 0
      for (let i = 0; i < data.length; i++) {
        const phase = ((i / rate) % 8) / 8
        const swell = phase < 0.42 ? Math.sin((phase / 0.42) * (Math.PI / 2)) ** 3 : Math.exp(-(phase - 0.42) * 6.5)
        // Fades to nothing before the next wave starts, so the loop has no seam.
        const tail = Math.min(1, (1 - phase) * 6)
        const noise = Math.random() * 2 - 1
        deep += (noise - deep) * (0.012 + 0.05 * swell * tail)
        foam += (noise - foam) * 0.35
        data[i] = deep * (0.3 + 0.9 * swell * tail) + (noise - foam) * 0.11 * swell ** 2 * tail
      }
    }),
    // A low breathing roar with pops of sap scattered over it.
    fire: loop(6, (data) => {
      let low = 0
      for (let i = 0; i < data.length; i++) {
        low += (Math.random() * 2 - 1 - low) * 0.045
        data[i] = low * (0.55 + 0.2 * Math.sin((2 * Math.PI * i) / (rate * 1.5)))
      }
      for (let pop = 0; pop < 90; pop++) {
        const start = Math.floor(Math.random() * (data.length - rate * 0.05))
        const peak = 0.08 + 0.55 * Math.random() ** 3
        const decay = rate * (0.0005 + 0.003 * Math.random())
        for (let i = 0; i < decay * 6; i++) data[start + i] += (Math.random() * 2 - 1) * peak * Math.exp(-i / decay)
      }
    }),
    // The artisan at work: chisel on stone, a few blows and a pause.
    forge: loop(3.2, (data) => {
      for (const [at, weight] of [[0.1, 0.7], [0.55, 0.75], [1, 1], [2.1, 0.8]]) {
        strike(data, at, [[2350, 0.28 * weight, 0.05], [3710, 0.16 * weight, 0.03], [190, 0.3 * weight, 0.02]], 0.35 * weight)
      }
    }),
    // Coins settling in the chests of the market.
    coins: loop(5, (data) => {
      for (const [at, pitch] of [[0.3, 1], [0.39, 1.19], [0.52, 0.93], [2.6, 1.12], [2.67, 0.97], [3.9, 1.06]]) {
        strike(data, at, [[4180 * pitch, 0.2, 0.09], [6270 * pitch, 0.12, 0.06], [2790 * pitch, 0.08, 0.12]], 0.05)
      }
    }),
  }

  const voices = (Object.keys(buffers) as Source[]).map((kind) => {
    const source = context.createBufferSource()
    source.buffer = buffers[kind]
    source.loop = true
    const gain = context.createGain()
    gain.gain.value = 0
    const side = typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : undefined
    source.connect(gain)
    if (side) gain.connect(side).connect(out)
    else gain.connect(out)
    source.start()
    return { kind, gain, side }
  })

  return (heard: Heard) => {
    for (const { kind, gain, side } of voices) {
      gain.gain.setTargetAtTime(heard[kind].level * volume[kind], context.currentTime, 0.15)
      side?.pan.setTargetAtTime(heard[kind].pan, context.currentTime, 0.1)
    }
  }
}
