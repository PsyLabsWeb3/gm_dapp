import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAccount, useConnect } from 'wagmi'
import { createGame } from '../../game/scene'
import {
  bottles,
  claim,
  discover,
  restart,
  restore,
  rewardKey,
  saveKey,
  unlocked,
  type Target,
  type Bottle,
  type Progress,
} from '../../game/progress'
import './style.css'
import { BottleCollection } from './BottleCollection'

type Screen = 'pause' | 'chest' | 'collection' | 'reset' | null
type Game = ReturnType<typeof createGame>
function icon(symbol: 'torch' | 'bottle' | 'pause' | 'play' | 'close' | 'gem' | 'back') {
  const paths = {
    torch: 'M8 12h8l-2 4h-4z M11 16v5h2v-5 M9 10C6 6 12 6 12 2c2 3 6 6 3 8 M12 10V8',
    bottle: 'M10 2h4v3h-4z M10 5v4l-3 3v9h10v-9l-3-3V5M7 14h10M7 18h10',
    pause: 'M9 5v14M15 5v14',
    play: 'M7 4l12 8L7 20z',
    close: 'M6 6l12 12M6 18L18 6',
    back: 'M20 12H4m7-7-7 7 7 7',
    gem: 'M12 2l9 10-9 10L3 12zM12 8l3 4-3 4-3-4z',
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={symbol === 'pause' ? 3 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[symbol]} />
    </svg>
  )
}

function loadState() {
  try {
    return restore(localStorage.getItem(saveKey))
  } catch {
    return restore(null)
  }
}
export default function Kukulcan() {
  const [progress, setProgress] = useState(loadState)
  const [loading, setLoading] = useState(0)
  const [screen, setScreen] = useState<Screen>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [message, notify] = useState('')
  const [near, setNear] = useState<Target | null>(null)
  const [quality, setQuality] = useState(() => (matchMedia('(pointer: coarse)').matches ? 0.85 : 1))
  const [storageError, setStorageError] = useState(false)
  const [hint, setHint] = useState(true)
  const [stick, setStick] = useState({ x: 0, y: 0 })
  const [receipts, setReceipts] = useState<string[]>([])
  const { address } = useAccount()
  const { connect, connectors, isPending, error: connectError } = useConnect()
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const state = useRef(progress)
  const opened = unlocked(progress)
  const key = address ? rewardKey(address) : ''
  const received = receipts.includes(key) || readReceipt(key)
  function readReceipt(k: string) {
    try {
      return !!k && sessionStorage.getItem(k) === '100'
    } catch {
      return false
    }
  }
  function save(next: Progress) {
    state.current = next
    setProgress(next)
    try {
      localStorage.setItem(saveKey, JSON.stringify(next))
    } catch {
      setStorageError(true)
    }
  }
  function collect() {
    if (!address || received || !opened) return
    try {
      claim(progress, address, sessionStorage)
    } catch {
      setStorageError(true)
    }
    setReceipts((old) => [...old, key])
  }
  useEffect(() => {
    const previousTitle = document.title
    document.title = 'El sello del templo · Guerrero Maya'
    const element = canvas.current!
    const start = requestAnimationFrame(() => {
      try {
        game.current = createGame(element, {
          state: () => state.current,
          action(id) {
            if (id === 'cofre') {
              notify('')
              setScreen('chest')
              return
            }
            const next = discover(state.current, id)
            save(next)
            notify(
              id in bottles
                ? 'Encontraste ' + bottles[id as Bottle]
                : unlocked(next)
                  ? 'El sello se ha roto · Vuelve al cofre'
                  : 'Antorcha encendida · ' + next.lit.length + '/3',
            )
          },
          loaded: setLoading,
          near: setNear,
          fail: setError,
          warn: () => notify('Reintentando cargar una botella…'),
          pause: () => setScreen((s) => (s ? null : 'pause')),
        })
      } catch {
        setError('No se pudo iniciar la escena 3D. Comprueba la aceleración gráfica del navegador.')
      }
    })
    const visibility = () => {
      if (document.hidden) setScreen((s) => s || 'pause')
    }
    const blur = () => {
      game.current?.input.reset()
      setStick({ x: 0, y: 0 })
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('blur', blur)
    return () => {
      document.title = previousTitle
      cancelAnimationFrame(start)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('blur', blur)
      game.current?.dispose()
      game.current = null
    }
  }, [retry])
  useEffect(() => {
    game.current?.pause(!!screen || !!error)
    if (screen) setStick({ x: 0, y: 0 })
  }, [screen, error])
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => notify(''), 3000)
    return () => clearTimeout(t)
  }, [message])
  useEffect(() => {
    if (loading !== 100) return
    const t = setTimeout(() => setHint(false), 9500)
    return () => clearTimeout(t)
  }, [loading])
  function joystick(e: PointerEvent<HTMLButtonElement>) {
    if (!game.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2
    const scale = Math.max(r.width * 0.31, Math.hypot(x, y))
    game.current.input.x = x / scale
    game.current.input.y = -y / scale
    setStick({ x: (x / scale) * 32, y: (y / scale) * 32 })
  }
  const prompt =
    near === 'cofre'
      ? opened
        ? 'Abrir cofre'
        : 'Examinar cofre'
      : near && near in bottles
        ? 'Recoger botella'
        : 'Encender antorcha'
  const loadingNow = loading < 100
  return (
    <main className="kuk" lang="es" aria-label="Kukulcán · El sello del templo">
      <canvas key={retry} ref={canvas} aria-label="Templo de Kukulcán en 3D" />
      <div className="kuk-shade" />
      {loadingNow || error ? (
        <div className="kuk-veil">
          <div className="kuk-panel">
            <small>Guerrero Maya</small>
            <h1>El sello del templo</h1>
            {error ? (
              <>
                <p role="alert">{error}</p>
                <button
                  className="kuk-primary"
                  onClick={() => {
                    setScreen(null)
                    setNear(null)
                    setError('')
                    setLoading(0)
                    setRetry((n) => n + 1)
                  }}
                >
                  Reintentar
                </button>
              </>
            ) : (
              <>
                <progress max="100" value={loading} />
                <p role="status">Preparando el templo · {loading}%</p>
              </>
            )}
            <Link to="/">Volver a la dApp</Link>
          </div>
        </div>
      ) : (
        <>
          <header>
            <div className="kuk-title">
              <small>{icon('gem')} Guerrero Maya</small>
              <h1>El sello del templo</h1>
              <span>
                {opened && received
                  ? 'Misión completada · 100 XP de demo'
                  : opened
                    ? 'Regresa al cofre de la plaza'
                    : 'Enciende las tres antorchas'}
              </span>
            </div>
            <div className="kuk-hud">
              <span aria-label="Antorchas">
                {icon('torch')}
                {progress.lit.length}/3
              </span>
              <button aria-label="Colección" onClick={() => setScreen('collection')}>
                {icon('bottle')}
                {progress.found.length}/7
              </button>
              <button aria-label="Pausa" onClick={() => setScreen('pause')}>
                {icon('pause')}
              </button>
            </div>
          </header>
          {storageError && (
            <div className="kuk-warning">Almacenamiento limitado · El avance podría perderse al salir.</div>
          )}
          <div className="kuk-feedback" role="status">
            {message && <strong>{message}</strong>}
          </div>
          {!screen && (
            <>
              {near && (
                <button className="kuk-action" onClick={() => game.current?.act()}>
                  <kbd>E</kbd>
                  {prompt}
                </button>
              )}
              {hint && !near && (
                <div className="kuk-hints">
                  <span>
                    <kbd>W A S D</kbd> Mover
                  </span>
                  <span>Arrastra para mirar</span>
                  <span>
                    <kbd>Mayús</kbd> Correr
                  </span>
                  <span>
                    <kbd>E</kbd> Interactuar
                  </span>
                </div>
              )}
              <button
                aria-label="Mover a Kukulcán"
                className="kuk-stick"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  joystick(e)
                }}
                onPointerMove={joystick}
                onLostPointerCapture={() => {
                  if (game.current) {
                    game.current.input.x = 0
                    game.current.input.y = 0
                  }
                  setStick({ x: 0, y: 0 })
                }}
              >
                <span style={{ transform: 'translate(' + stick.x + 'px,' + stick.y + 'px)' }} />
              </button>
              <button
                className="kuk-run"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  if (game.current) game.current.input.run = true
                }}
                onLostPointerCapture={() => {
                  if (game.current) game.current.input.run = false
                }}
              >
                Correr
              </button>
              {hint && <span className="kuk-touch">Desliza para mirar</span>}
            </>
          )}
          {screen === 'collection' && (
            <BottleCollection found={progress.found} onResume={() => setScreen(null)} />
          )}
          {screen && screen !== 'collection' && (
            <div className="kuk-veil">
              <section role="dialog" aria-modal="true" aria-label="Menú de aventura" className="kuk-panel">
                <button className="kuk-close" aria-label="Cerrar" onClick={() => setScreen(null)}>
                  {icon('close')}
                </button>
                <small>Guerrero Maya</small>
                {screen === 'pause' && (
                  <>
                    <h2>En pausa</h2>
                    <p>Explora la estatua, los pilares y la terraza. El calendario marca cada llama.</p>
                    <label>
                      Calidad gráfica{' '}
                      <select
                        value={quality}
                        onChange={(e) => {
                          const q = Number(e.target.value)
                          setQuality(q)
                          game.current?.quality(q)
                        }}
                      >
                        <option value={0.65}>Ligera</option>
                        <option value={0.85}>Media</option>
                        <option value={1}>Alta</option>
                      </select>
                    </label>
                    <button className="kuk-primary" onClick={() => setScreen(null)}>
                      {icon('play')} Continuar
                    </button>
                    <button onClick={() => setScreen('collection')}>
                      Colección · {progress.found.length}/7
                    </button>
                    <button onClick={() => setScreen('reset')}>Repetir misión</button>
                    <Link to="/">{icon('back')} Volver a la dApp</Link>
                  </>
                )}
                {screen === 'reset' && (
                  <>
                    <h2>¿Repetir misión?</h2>
                    <p>
                      Se apagarán las antorchas y el cofre se cerrará. Conservarás tu colección y los XP de
                      esta sesión.
                    </p>
                    <button
                      className="kuk-primary"
                      onClick={() => {
                        save(restart(progress))
                        game.current?.restart()
                        notify('')
                        setScreen(null)
                      }}
                    >
                      Reiniciar aventura
                    </button>
                    <button onClick={() => setScreen('pause')}>Cancelar</button>
                  </>
                )}
                {screen === 'chest' && (
                  <>
                    <h2>{opened ? 'Misión completada' : 'El cofre está sellado'}</h2>
                    {opened ? (
                      <>
                        <strong>100 XP de demo</strong>
                        <p>Solo para esta sesión. Sin transacciones ni valor real.</p>
                        {address ? (
                          <>
                            <p>
                              {address.slice(0, 6)}…{address.slice(-4)}
                            </p>
                            <button disabled={received} className="kuk-primary" onClick={collect}>
                              {received ? 'Recompensa ya recibida' : 'Reclamar 100 XP de demo'}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              disabled={isPending || !connectors.length}
                              className="kuk-primary"
                              onClick={() => connect({ connector: connectors[0] })}
                            >
                              {isPending ? 'Conectando…' : 'Conectar wallet'}
                            </button>
                            {connectError || !connectors.length ? (
                              <p role="alert">
                                Conexión no disponible o cancelada. Puedes reintentar con MetaMask en este
                                navegador.
                              </p>
                            ) : null}
                          </>
                        )}
                      </>
                    ) : (
                      <p>
                        Antorchas encendidas · {progress.lit.length}/3. Busca junto a la estatua, entre los
                        pilares y en la terraza.
                      </p>
                    )}
                    <button onClick={() => setScreen(null)}>Seguir explorando</button>
                  </>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </main>
  )
}
