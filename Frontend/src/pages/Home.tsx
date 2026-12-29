import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { explore } from '../home/explore'
import type { Effect } from '../home/effects'
import { music } from '../home/music'
import { zones, type Zone } from '../home/world'
import './home.css'
import { Loading, Unavailable } from './Loading'

type Explorer = Awaited<ReturnType<typeof explore>>
const pieces = [
  ['kukulcan', 'Kukulkan Warrior'],
  ['arma', 'Obsidian Blade'],
  ['martillo', 'War Hammer'],
  ['icono', 'Maguey Shield'],
] as const

const bottles = [
  ['joven', 'Joven'],
  ['colibri', 'Colibrí'],
  ['lagartija', 'Green Lizard'],
  ['reposado', 'Reposado'],
  ['pintada', 'Hand Painted'],
  ['espadin', 'Espadín & Tepeztate'],
  ['violeta', 'Violet Edition'],
] as const

function Pending({ items }: { items: string[] }) {
  return (
    <dl className="gm-data">
      {items.map((item) => <div key={item}><dt>{item}</dt><dd>Coming soon</dd></div>)}
    </dl>
  )
}

// The thumb stick of touch screens: the further it is pushed, the faster the visitor walks.
function Stick({ onSteer }: { onSteer(sideways: number, straight: number): void }) {
  const knob = useRef<HTMLSpanElement>(null)
  function push(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const base = event.currentTarget.getBoundingClientRect()
    const reach = base.width / 2
    const x = (event.clientX - base.left - reach) / reach
    const y = (event.clientY - base.top - reach) / reach
    const length = Math.hypot(x, y)
    const scale = 1 / Math.max(1, length)
    knob.current!.style.transform = `translate(${x * scale * reach * 0.55}px, ${y * scale * reach * 0.55}px)`
    // A thumb resting near the middle does not walk.
    if (length < 0.15) onSteer(0, 0)
    else onSteer(x * scale, -y * scale)
  }
  return (
    <div
      className="gm-stick"
      role="application"
      aria-label="Movement stick"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        push(event)
      }}
      onPointerMove={push}
      onLostPointerCapture={() => {
        knob.current!.style.transform = ''
        onSteer(0, 0)
      }}
    >
      <span ref={knob} />
    </div>
  )
}

// UI only: the wallet and the contract are not connected yet.
function Mint() {
  const [piece, setPiece] = useState<string>(pieces[0][0])
  const [amount, setAmount] = useState(1)
  return (
    <>
      <p>Choose the piece you want to forge.</p>
      <div className="gm-pieces" role="radiogroup" aria-label="Piece">
        {pieces.map(([id, name]) => (
          <label key={id} className="gm-piece">
            <input type="radio" name="piece" value={id} checked={piece === id} onChange={() => setPiece(id)} />
            <img src={'/game/home/nft/' + id + '.webp'} alt="" />
            <span>{name}</span>
          </label>
        ))}
      </div>
      <div className="gm-amount">
        <span>Quantity</span>
        <button onClick={() => setAmount(Math.max(1, amount - 1))} aria-label="Remove one">−</button>
        <output>{amount}</output>
        <button onClick={() => setAmount(Math.min(10, amount + 1))} aria-label="Add one">+</button>
      </div>
      <Pending items={['Price', 'Supply']} />
      <button className="gm-button gm-primary" disabled>Mint coming soon</button>
    </>
  )
}

function ZoneContent({ zone }: { zone: Zone }) {
  const location = useLocation()
  if (zone.slug === 'map') return (
    <>
      <p>The city of Guerrero Maya. Follow the white roads or travel from here.</p>
      <ul className="gm-places">
        {zones.filter((item) => item.slug !== 'map').map((item) => (
          <li key={item.id}><Link to={'/' + item.slug} replace state={location.state}><strong>{item.label}</strong><span>{item.place}</span></Link></li>
        ))}
      </ul>
    </>
  )
  if (zone.slug === 'game') return (
    <>
      <p>Explore the temple, light the torches and find the hidden bottles. Open the portal to roam the jungle and uncover its chests.</p>
      <Link className="gm-button gm-primary" to="/jugar/kukulcan">Play Kukulcán <span aria-hidden="true">↗</span></Link>
    </>
  )
  if (zone.slug === 'tokenomics') return (
    <>
      <p>$MZCAL is the currency of the Guerrero Maya world.</p>
      <Pending items={['Utility', 'Distribution', 'Emissions', 'Unlocks']} />
    </>
  )
  if (zone.slug === 'mint') return <Mint />
  if (zone.slug === 'mezcal') return (
    <>
      <p>From the maguey field to the bottle. Inspired by the agave drinks of Maya tradition.</p>
      <ul className="gm-pieces">
        {bottles.map(([id, name]) => (
          <li key={id} className="gm-piece">
            <img src={'/game/kukulcan/detail/' + id + '.webp'} alt="" loading="lazy" />
            <span>{name}</span>
          </li>
        ))}
      </ul>
      <Pending items={['Maguey', 'Process', 'Formats']} />
      <p className="gm-note">18+ only. Drink responsibly.</p>
    </>
  )
  return (
    <>
      <p>Browse the designs of the Guerrero Maya collection.</p>
      <ul className="gm-pieces">
        {pieces.map(([id, name]) => (
          <li key={id} className="gm-piece">
            <img src={'/game/home/nft/' + id + '.webp'} alt="" loading="lazy" />
            <span>{name}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Home() {
  const location = useLocation()
  const navigate = useNavigate()
  const zone = zones.find((item) => item.slug === location.pathname.split('/')[1])
  const canvas = useRef<HTMLCanvasElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const explorer = useRef<Explorer | null>(null)
  const open = useRef<(id: number) => void>(() => {})
  const soundToggle = useRef<() => void>(() => {})
  const [soundActive, setSoundActive] = useState(false)
  const play = useRef<(effect: Effect) => void>(() => {})
  const [stage, setStage] = useState<'loading' | 'ready' | 'error'>('loading')
  const [near, setNear] = useState(0)
  const [locked, setLocked] = useState(false)
  // The last zone stays drawn while its stela sinks back into the ground.
  const [shown, setShown] = useState(zone)
  if (zone && zone !== shown) setShown(zone)

  useEffect(() => {
    open.current = (id) => {
      const target = zones.find((item) => item.id === id)
      if (target) void navigate('/' + target.slug, { state: { fromWorld: true } })
    }
  }, [navigate])

  useEffect(() => {
    const controller = new AbortController()
    const sound = music(controller.signal, setSoundActive)
    soundToggle.current = sound.toggle
    play.current = sound.play
    void explore({
      canvas: canvas.current!,
      signal: controller.signal,
      onNear: setNear,
      onArrive: () => sound.play('near'),
      onHear: sound.hear,
      onStep: (paved) => sound.play(paved ? 'stone' : 'earth'),
      onOpen: (id) => open.current(id),
      onLock: setLocked,
    }).then((instance) => {
      if (!controller.signal.aborted) {
        explorer.current = instance
        setStage('ready')
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        console.error('Could not initialize Guerrero Maya world', error)
        setStage('error')
      }
    })
    return () => {
      controller.abort()
      explorer.current = null
    }
  }, [])

  useEffect(() => {
    const panel = dialog.current!
    explorer.current?.pause(!!zone)
    panel.classList.toggle('gm-closing', !zone && panel.open)
    if (zone) {
      explorer.current?.teleport(zone.id)
      if (!panel.open) {
        panel.showModal()
        play.current('open')
      }
      return
    }
    if (!panel.open) return
    play.current('close')
    // Close once the stone has finished moving; at once if motion is reduced.
    let reopened = false
    void Promise.allSettled(panel.getAnimations().map((animation) => animation.finished)).then(() => {
      if (reopened) return
      panel.classList.remove('gm-closing')
      panel.close()
    })
    return () => { reopened = true }
  }, [zone, stage])

  // Asked for only once: × and Esc can both arrive before the address has changed.
  const leaving = useRef(false)
  useEffect(() => { leaving.current = false }, [location.key])

  // Opened from the world, closing goes back to it, so that Back does not pile up entries.
  function closePanel() {
    if (leaving.current) return
    leaving.current = true
    if (location.state?.fromWorld) void navigate(-1)
    else void navigate('/', { replace: true })
  }

  const hint = zones.find((item) => item.id === near)

  return (
    <main className="gm-world">
      <canvas ref={canvas} tabIndex={0} aria-label="Guerrero Maya city. WASD to move, E to interact, M to mute." />
      {stage !== 'error' && <Loading done={stage === 'ready'} />}
      {stage === 'error' && (
        <Unavailable>
          <nav aria-label="Zones">
            {zones.filter((item) => item.slug !== 'map').map((item) => <Link key={item.id} to={'/' + item.slug}>{item.label}</Link>)}
          </nav>
        </Unavailable>
      )}

      {stage === 'ready' && (
        <>
          <button className="gm-sound" type="button" data-home-sound aria-pressed={soundActive}
            aria-label="Sound" onClick={() => soundToggle.current()}>
            {soundActive ? 'Sound on' : 'Sound off'}
          </button>
          {hint && (
            <button
              className="gm-prompt"
              onClick={() => explorer.current?.interact()}
              // A second finger makes no click: without this, E would not answer while the stick is held.
              onPointerDown={(event) => { if (!event.isPrimary) explorer.current?.interact() }}
            >
              <kbd>E</kbd> <span>{hint.slug === 'game' ? 'Enter the game' : hint.place}</span>
            </button>
          )}
          {!locked && !zone && <p className="gm-status gm-enter">Click to enter · Esc to leave</p>}
          <Stick onSteer={(sideways, straight) => explorer.current?.steer(sideways, straight)} />
        </>
      )}

      <dialog
        ref={dialog}
        className="gm-panel"
        aria-labelledby="gm-panel-title"
        onCancel={(event) => { event.preventDefault(); closePanel() }}
        // The browser may close it on its own (Esc before any click): the address has to follow.
        onClose={() => { if (zone && !dialog.current?.open) closePanel() }}
        onClick={(event) => {
          // The close button is left out: closing has its own sound.
          if ((event.target as Element).closest('a, input, button:not(.gm-close)')) play.current('tap')
        }}
      >
        {shown && <>
          <button className="gm-close" onClick={closePanel} aria-label="Back to the world">×</button>
          <div className="gm-face" key={shown.id}>
            <p className="gm-eyebrow">{shown.place}</p>
            <h2 id="gm-panel-title">{shown.label}</h2>
            <ZoneContent zone={shown} />
          </div>
        </>}
      </dialog>
    </main>
  )
}
