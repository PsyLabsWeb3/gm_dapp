// Original night ritual for the city, synthesized: jungle air, a breathing drone, low voices,
// clay ocarina, conch call, rain stick and a slow skin drum. There is no beat to march to.
import { effects, hall, noise, type Effect } from './effects'
import { places, type Heard } from './places'

// Seconds before the pattern starts over.
export const cycle = 64

// Low voices move between these fifths, a new one every 16 seconds.
const chants = [[146.8, 220], [130.8, 196], [116.5, 174.6], [110, 164.8]] as const
// Ocarina phrases in D minor pentatonic: [seconds after the phrase starts, frequency, length].
const phrases: Record<number, readonly (readonly [number, number, number])[]> = {
  6: [[0, 440, 0.9], [0.9, 587.3, 2.8]],
  22: [[0, 698.5, 0.5], [0.5, 784, 0.5], [1, 587.3, 2.4], [3.6, 523.3, 2]],
  38: [[0, 880, 1.6], [1.7, 784, 0.6], [2.3, 698.5, 3]],
  52: [[0, 587.3, 0.7], [0.7, 440, 0.7], [1.4, 523.3, 0.5], [1.9, 440, 3.4]],
}

export function compose(context: BaseAudioContext, out: AudioNode) {
  const grain = noise(context)
  const room = hall(context, out, 4.5, 0.45)

  function envelope(at: number, peak: number, attack: number, length: number, space = 1) {
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(peak, at + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    gain.connect(out)
    const send = context.createGain()
    send.gain.value = space
    gain.connect(send).connect(room)
    return gain
  }

  function tone(type: OscillatorType, frequency: number, at: number, length: number, target: AudioNode) {
    const oscillator = context.createOscillator()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, at)
    oscillator.connect(target)
    oscillator.start(at)
    oscillator.stop(at + length)
    return oscillator
  }

  function filter(type: BiquadFilterType, frequency: number, q: number, target: AudioNode) {
    const node = context.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.Q.value = q
    node.connect(target)
    return node
  }

  function hiss(at: number, length: number, target: AudioNode) {
    const source = context.createBufferSource()
    source.buffer = grain
    source.loop = true
    source.connect(target)
    source.start(at, Math.random() * 0.8)
    source.stop(at + length)
  }

  function wobble(voice: OscillatorNode, rate: number, depth: number, at: number, length: number) {
    const amount = context.createGain()
    amount.gain.value = depth
    amount.connect(voice.frequency)
    tone('sine', rate, at, length, amount)
  }

  // Night wind through the canopy, rising and falling on its own.
  const air = context.createBufferSource()
  air.buffer = grain
  air.loop = true
  const breeze = context.createGain()
  breeze.gain.value = 0.05
  breeze.connect(out)
  const canopy = filter('lowpass', 380, 0.7, breeze)
  const gust = context.createOscillator()
  gust.frequency.value = 0.07
  const reach = context.createGain()
  reach.gain.value = 190
  gust.connect(reach).connect(canopy.frequency)
  air.connect(canopy)
  air.start()
  gust.start()

  function cricket(at: number, frequency: number, peak: number) {
    for (let k = 0; k < 4; k++) {
      const start = at + k * 0.026
      tone('sine', frequency, start, 0.018, envelope(start, peak, 0.004, 0.018, 0.2))
    }
  }

  function drone(at: number) {
    const length = 21
    const soft = filter('lowpass', 230, 0.7, envelope(at, 0.085, 4, length, 0.3))
    for (const frequency of [73.4, 73.9, 110]) tone('sawtooth', frequency, at, length, soft)
  }

  // A vowel is two resonances; sawtooth voices through them read as a distant chant.
  function chant(at: number, notes: readonly number[]) {
    const length = 18
    const gain = envelope(at, 0.2, 6, length, 1.6)
    const low = filter('bandpass', 430, 5, gain)
    const high = filter('bandpass', 820, 8, gain)
    for (const note of notes) {
      for (const detune of [0.994, 1.006]) {
        const voice = tone('sawtooth', note * detune, at, length, low)
        voice.connect(high)
        wobble(voice, 4.2 + Math.random(), note * 0.008, at, length)
      }
    }
  }

  function ocarina(at: number, frequency: number, length: number) {
    const gain = envelope(at, 0.09, 0.16, length + 0.5, 2.2)
    const voice = tone('sine', frequency * 0.96, at, length + 0.5, gain)
    voice.frequency.exponentialRampToValueAtTime(frequency, at + 0.18)
    wobble(voice, 5, frequency * 0.011, at, length + 0.5)
    hiss(at, length, filter('bandpass', frequency * 2, 6, envelope(at, 0.035, 0.1, length, 1.5)))
  }

  function conch(at: number) {
    const length = 6
    const soft = filter('lowpass', 260, 1.5, envelope(at, 0.085, 2, length, 2))
    soft.frequency.setValueAtTime(260, at)
    soft.frequency.linearRampToValueAtTime(950, at + 2.6)
    for (const detune of [0.996, 1, 1.004]) {
      const voice = tone('sawtooth', 146.8 * detune * 0.93, at, length, soft)
      voice.frequency.exponentialRampToValueAtTime(146.8 * detune, at + 1.6)
    }
  }

  function drum(at: number, peak: number) {
    tone('sine', 74, at, 1.5, envelope(at, peak, 0.008, 1.5, 0.8)).frequency.exponentialRampToValueAtTime(38, at + 0.5)
  }

  function rainStick(at: number) {
    for (let k = 0; k < 70; k++) {
      const start = at + (k / 70) * 3 + Math.random() * 0.06
      const swell = Math.sin((Math.PI * (k + 1)) / 72)
      hiss(start, 0.035, filter('bandpass', 2800 + Math.random() * 3200, 3, envelope(start, 0.05 * swell, 0.004, 0.035, 0.6)))
    }
  }

  // The tecolote, messenger of the underworld.
  function owl(at: number) {
    for (const [after, length] of [[0, 0.3], [0.45, 0.8]]) {
      const start = at + after
      tone('sine', 392, start, length, envelope(start, 0.05, 0.08, length, 2)).frequency.linearRampToValueAtTime(352, start + length)
    }
  }

  // `second` counts up without end; `at` is when it falls on the audio clock.
  return function play(second: number, at: number) {
    const where = second % cycle
    cricket(at + Math.random() * 0.12, 4350, 0.012)
    if (second % 3 !== 0) cricket(at + 0.5 + Math.random() * 0.1, 5100, 0.007)
    if (where % 16 === 0) {
      drone(at)
      chant(at, chants[where / 16])
    }
    if (where % 8 === 4) {
      drum(at, 0.42)
      drum(at + 0.46, 0.24)
    }
    phrases[where]?.forEach(([after, frequency, length]) => ocarina(at + after, frequency, length))
    if (where === 44) conch(at)
    if (where === 14 || where === 46) rainStick(at)
    if (where === 30) owl(at)
  }
}

// Unlock Web Audio from a direct gesture and report the state the browser actually reached.
export function music(signal: AbortSignal, onActive: (active: boolean) => void) {
  let context: AudioContext | undefined
  let effect: ReturnType<typeof effects> | undefined
  let around: ReturnType<typeof places> | undefined
  let lastHeard: Heard | undefined
  let pendingEffect: { name: Effect; at: number } | undefined
  let muted = false
  let timer = 0
  let frame = 0
  let ambienceFrame = 0

  function update() {
    if (signal.aborted) return
    const active = !muted && !document.hidden && context?.state === 'running'
    onActive(active)
    if (!active) {
      cancelAnimationFrame(frame)
      frame = 0
      return
    }
    if (!timer && !frame) frame = requestAnimationFrame(() => initialize(context!))
  }

  function initialize(audio: AudioContext) {
    frame = 0
    if (signal.aborted || muted || audio.state !== 'running') return

    try {
      const limiter = audio.createDynamicsCompressor()
      limiter.connect(audio.destination)
      const near = audio.createGain()
      near.gain.value = 0.7
      near.connect(limiter)
      effect = effects(audio, near)
      if (pendingEffect && performance.now() - pendingEffect.at < 250) {
        effect(pendingEffect.name, audio.currentTime + 0.01)
      }
      pendingEffect = undefined

      const night = audio.createGain()
      night.gain.value = 0.6
      night.connect(limiter)
      const play = compose(audio, night)
      let second = 0
      let next = audio.currentTime + 0.1
      timer = window.setInterval(() => {
        if (audio.state !== 'running') return
        if (next < audio.currentTime - 0.3) {
          const missed = Math.ceil(audio.currentTime - next)
          second += missed
          next += missed
        }
        while (next < audio.currentTime + 0.3) play(second++, next++)
      }, 80)

      // Ambient buffers take the longest to build. Start effects and music one frame earlier.
      ambienceFrame = requestAnimationFrame(() => {
        ambienceFrame = 0
        if (signal.aborted) return
        try {
          around = places(audio, near)
          if (lastHeard) around(lastHeard)
        } catch (error) {
          console.warn('Could not initialize home ambience', error)
        }
      })
    } catch (error) {
      console.warn('Could not initialize home audio', error)
      void audio.close().catch(() => {})
      context = undefined
      effect = undefined
      update()
    }
  }

  function sync() {
    if (!context) return
    const operation = muted || document.hidden ? context.suspend() : context.resume()
    void operation.then(update, update)
  }

  function start() {
    if (muted || signal.aborted || document.hidden) return
    try {
      // Keep playback audible after a gesture when the iOS ringer is silenced.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
      if (session && session.type !== 'playback') {
        const previousType = session.type
        try {
          session.type = 'playback'
          signal.addEventListener('abort', () => {
            if (session.type === 'playback') session.type = previousType
          }, { once: true })
        } catch {
          // Some browsers restrict modifications to the audio session.
        }
      }
      if (!context) {
        context = new AudioContext()
        context.addEventListener('statechange', update, { signal })
      }
      sync()
    } catch (error) {
      console.warn('Could not unlock home audio', error)
      update()
    }
  }

  function toggle() {
    if (!muted && context?.state === 'running') {
      muted = true
      pendingEffect = undefined
      update()
      sync()
      return
    }
    muted = false
    start()
  }

  window.addEventListener('click', (event) => {
    if (event.isTrusted && !(event.target instanceof Element && event.target.closest('[data-home-sound]'))) start()
  }, { capture: true, signal })
  window.addEventListener('keydown', (event) => {
    if (!event.isTrusted || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.code === 'KeyM') {
      if (!event.repeat) toggle()
    } else {
      start()
    }
  }, { signal })
  document.addEventListener('visibilitychange', sync, { signal })
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame)
    cancelAnimationFrame(ambienceFrame)
    window.clearInterval(timer)
    void context?.close().catch(() => {})
    context = undefined
    effect = undefined
    around = undefined
  }, { once: true })

  return {
    toggle,
    play(name: Effect) {
      if (!context || muted) return
      if (!effect) pendingEffect = { name, at: performance.now() }
      else if (context.state === 'running') effect(name, context.currentTime + 0.01)
    },
    hear(heard: Heard) {
      lastHeard = heard
      around?.(heard)
    },
  }
}
