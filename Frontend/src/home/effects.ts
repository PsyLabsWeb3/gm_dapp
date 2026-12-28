// Short synthesized effects: footsteps on white road or earth, and the slit drum of the panels.

export type Effect = 'stone' | 'earth' | 'near' | 'open' | 'close' | 'tap'

export function noise(context: BaseAudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

// A long stone-plaza reverb built from decaying noise. Returns its input.
export function hall(context: BaseAudioContext, out: AudioNode, seconds: number, level: number) {
  const convolver = context.createConvolver()
  const impulse = context.createBuffer(2, context.sampleRate * seconds, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const tail = impulse.getChannelData(channel)
    for (let i = 0; i < tail.length; i++) tail[i] = (Math.random() * 2 - 1) * (1 - i / tail.length) ** 3
  }
  convolver.buffer = impulse
  const wet = context.createGain()
  wet.gain.value = level
  convolver.connect(wet).connect(out)
  return convolver
}

export function effects(context: BaseAudioContext, out: AudioNode) {
  const grain = noise(context)
  const room = hall(context, out, 1.6, 0.3)

  function envelope(at: number, peak: number, attack: number, length: number, space = 0) {
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(peak, at + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    gain.connect(out)
    if (space) {
      const send = context.createGain()
      send.gain.value = space
      gain.connect(send).connect(room)
    }
    return gain
  }

  // Filtered noise; `to` slides the filter, as when a slab is dragged.
  function scrape(type: BiquadFilterType, from: number, to: number, at: number, length: number, target: AudioNode) {
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    source.buffer = grain
    source.loop = true
    filter.type = type
    filter.frequency.setValueAtTime(from, at)
    filter.frequency.exponentialRampToValueAtTime(to, at + length)
    source.connect(filter).connect(target)
    source.start(at, Math.random() * 0.8)
    source.stop(at + length)
  }

  function tone(from: number, to: number, at: number, length: number, target: AudioNode, glide = length) {
    const oscillator = context.createOscillator()
    oscillator.frequency.setValueAtTime(from, at)
    oscillator.frequency.exponentialRampToValueAtTime(to, at + glide)
    oscillator.connect(target)
    oscillator.start(at)
    oscillator.stop(at + length)
  }

  // Tunkul, the Maya slit drum: a hollowed log struck on one of its two tongues. The knock of the
  // stick, then the wood ringing with its uneven overtones.
  function tunkul(at: number, pitch: number, peak: number) {
    scrape('bandpass', 2200, 2200, at, 0.02, envelope(at, peak * 0.7, 0.001, 0.02, 0.2))
    tone(pitch * 1.06, pitch, at, 0.5, envelope(at, peak, 0.003, 0.48, 0.6), 0.03)
    tone(pitch * 2.76, pitch * 2.76, at, 0.18, envelope(at, peak * 0.3, 0.002, 0.16, 0.4))
    tone(pitch * 5.4, pitch * 5.4, at, 0.07, envelope(at, peak * 0.1, 0.001, 0.06, 0.2))
  }

  return function play(effect: Effect, at: number) {
    // No two steps sound exactly alike.
    const vary = 0.88 + Math.random() * 0.24
    if (effect === 'stone') {
      scrape('bandpass', 1700 * vary, 900 * vary, at, 0.07, envelope(at, 0.3, 0.003, 0.07, 0.25))
      tone(130 * vary, 70, at, 0.09, envelope(at, 0.28, 0.004, 0.09))
    } else if (effect === 'earth') {
      scrape('lowpass', 1100 * vary, 350, at, 0.13, envelope(at, 0.3, 0.012, 0.13))
      scrape('highpass', 2600 * vary, 2200, at + 0.035, 0.07, envelope(at + 0.035, 0.05, 0.01, 0.07))
      tone(90 * vary, 50, at, 0.1, envelope(at, 0.2, 0.006, 0.1))
    } else if (effect === 'near') {
      for (const [frequency, peak] of [[1174.7, 0.09], [1760, 0.05]]) {
        tone(frequency, frequency, at, 0.6, envelope(at, peak, 0.004, 0.6, 1))
      }
    } else if (effect === 'open') {
      // Two strikes going up to open, going down to close.
      tunkul(at, 185, 0.38)
      tunkul(at + 0.14, 247, 0.48)
    } else if (effect === 'close') {
      tunkul(at, 247, 0.38)
      tunkul(at + 0.14, 165, 0.48)
    } else {
      scrape('bandpass', 2600, 1800, at, 0.03, envelope(at, 0.22, 0.002, 0.03))
      tone(620, 440, at, 0.06, envelope(at, 0.16, 0.002, 0.06, 0.2))
    }
  }
}
