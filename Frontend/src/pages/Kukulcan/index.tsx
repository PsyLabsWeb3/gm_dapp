import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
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
import { connectionText, photonId, useParty } from './useParty'
import { partyPreference, personalJourney, sharedJourney, sharedKey } from '../../game/network/trip'
import { journeyKey, restoreJourney, start, tally, type Journey } from '../../game/progress/journey'
import './style.css'
import { useWorld } from './useWorld'
import { eligible, type Work } from '../../game/farm/model'
import { stations, type Marker, type Station, type Duel, type Panel } from '../../game/farm/navigation'
import { FarmPanel, FightHud } from './FarmPanel'
import { Conversation, QuestLog } from './Conversation'
import { roles, quests, instruction, type Host, type Role } from '../../game/progress/quests'
import type { Location } from '../../game/progress/journey'
import { JungleMap } from './JungleMap'
import { exploration, type Atlas } from '../../game/progress/atlas'
import { BottleCollection } from './BottleCollection'

type Screen =
  | 'map'
  | 'quests'
  | 'talk'
  | 'farm'
  | 'travelError'
  | 'pause'
  | 'chest'
  | 'collection'
  | 'reset'
  | null
type Game = ReturnType<typeof createGame>
function icon(symbol: 'map' | 'torch' | 'bottle' | 'pause' | 'play' | 'close' | 'gem' | 'back') {
  const paths = {
    map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3z M9 2v17 M15 5v17',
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

function browserValue(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function loadState() {
  try {
    return restore(localStorage.getItem(saveKey))
  } catch {
    return restore(null)
  }
}
export default function Kukulcan() {
  const [shared, setShared] = useState(() => !!photonId && browserValue(partyPreference) !== 'solo')
  function switchMode() {
    try {
      localStorage.setItem(partyPreference, shared ? 'solo' : 'shared')
    } catch {
      // The switch still works for this session.
    }
    setShared(!shared)
  }
  return <Adventure key={String(shared)} shared={shared} switchMode={switchMode} />
}

function Adventure({ shared, switchMode }: { shared: boolean; switchMode: () => void }) {
  const [progress, setProgress] = useState(loadState)
  const [personal] = useState(() => restoreJourney(browserValue(journeyKey), unlocked(progress)))
  const [initialJourney] = useState(() =>
    shared ? sharedJourney(personal, browserValue(sharedKey)) : personal,
  )
  const saveJourney = useCallback(
    (journey: Journey) => {
      if (shared) write(sharedKey, { jungle: journey.jungle })
      write(journeyKey, shared ? personalJourney(personal, journey) : journey)
    },
    [personal, shared],
  )
  const [explored] = useState(() => {
    const fog = exploration(initialJourney.seed)
    fog.merge(browserValue(fog.key))
    return fog
  })
  const [chart, setChart] = useState<{ atlas: Atlas; player: Location } | null>(null)
  const trip = useRef({ ...initialJourney })
  const [portal, setPortal] = useState(initialJourney.portal)
  const [level, setLevel] = useState(initialJourney.level)
  const inJungle = level === 'jungle'
  const [traveling, setTraveling] = useState(false)
  const { address } = useAccount()
  const { world, owner, active, current, dispatch, warning, warn, busy, offline } = useWorld(address)
  const { ledger } = world
  const chestCount = useMemo(() => Object.keys(ledger).filter((key) => key.startsWith('1:')).length, [ledger])
  const farm = world.farms[owner]
  const count = useMemo(
    () => eligible(world, initialJourney.seed, owner).length,
    [world, initialJourney.seed, owner],
  )
  const [inside, setInside] = useState(false)
  const [panel, setPanel] = useState<Panel>('land')
  const [marker, mark] = useState<Marker | null>(null)
  const [station, nearStation] = useState<Station | null>(null)
  const [duel, setDuel] = useState<Duel | null>(null)
  const { pending, claimed } = useMemo(() => tally(ledger), [ledger])
  const [loading, setLoading] = useState(0)
  const [speaker, setSpeaker] = useState<{ host: Host; position: Location } | null>(null)
  const book = world.journals?.[initialJourney.seed] ?? {}
  const activeQuests = roles.filter((key) => book[key] && !book[key].done)
  const completed = roles.filter((key) => book[key]?.done).length
  const [selection, select] = useState<Role | null>()
  const tracking =
    selection === null
      ? null
      : selection && activeQuests.includes(selection)
        ? selection
        : (activeQuests[0] ?? null)
  const tracked = useRef<Role | null>(null)
  useLayoutEffect(() => {
    tracked.current = tracking
  }, [tracking])
  function follow(role: Role | null) {
    game.current?.guideVillage(false)
    guideVillages(false)
    select(role)
    setScreen(null)
  }
  async function submit(role: Role, step: 'accept' | 'deliver') {
    if (!speaker || busy) return false
    const ok = await dispatch({ type: 'quest', seed: initialJourney.seed, role, step, ...speaker })
    if (ok && step === 'accept') {
      follow(role)
      notify('Misión aceptada · ' + quests[role].title)
    }
    return ok
  }
  const [villages, guideVillages] = useState(false)
  function toggleGuide() {
    game.current?.guideVillage(!villages)
    guideVillages(!villages)
    setScreen(null)
  }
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
  const { connect, connectors, isPending, error: connectError } = useConnect()
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const {
    party,
    status,
    count: players,
  } = useParty(game, shared && inJungle && !inside && !error && loading === 100)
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
  const save = useCallback((next: Progress) => {
    state.current = next
    setProgress(next)
    write(saveKey, next)
  }, [])
  function write(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      setStorageError(true)
    }
  }
  const panelRef = useRef(panel)
  useLayoutEffect(() => {
    panelRef.current = panel
  }, [panel])
  const lastOwner = useRef(owner)
  const openPanel = useCallback(
    (value: Panel) => {
      warn('')
      setPanel(value)
      setScreen('farm')
    },
    [warn],
  )
  const showMap = useCallback(() => {
    const instance = game.current
    const player = instance?.junglePosition()
    if (!instance || !player) return
    instance.pause(true)
    explored.visit(player)
    explored.merge(browserValue(explored.key))
    const world = current.current
    setChart({ atlas: explored.snapshot(world.ledger, world.journals?.[initialJourney.seed] ?? {}), player })
    notify('')
    setScreen('map')
  }, [current, explored, initialJourney.seed])
  useEffect(() => {
    if (!inJungle || inside || traveling || error || loading !== 100) return
    function onMapKey(event: KeyboardEvent) {
      if (event.code !== 'KeyM' || event.repeat || event.metaKey || event.altKey || event.ctrlKey) return
      if (screen === 'map') setScreen(null)
      else if (!screen || screen === 'pause') showMap()
    }
    window.addEventListener('keydown', onMapKey)
    return () => window.removeEventListener('keydown', onMapKey)
  }, [inJungle, inside, traveling, error, loading, screen, showMap])
  function leave() {
    game.current?.leaveFarm()
    setScreen(null)
  }
  useLayoutEffect(() => {
    if (lastOwner.current !== owner) {
      lastOwner.current = owner
      if (inside) {
        game.current?.leaveFarm()
        setScreen(null)
        notify('Wallet cambiada · Volviste a la selva')
      }
    }
  }, [owner, inside])
  async function send(action: Work) {
    if (!farm || busy || !inside) return
    const ok = await dispatch({ type: 'work', revision: farm.revision, action })
    if (!ok) return
    const next = current.current.farms[owner]
    if (action.type === 'step' || action.type === 'begin') {
      if (next.batch) openPanel('guide')
      else openPanel('lots')
    }
    if (action.type === 'collect') openPanel('lots')
  }
  function closePanel() {
    if (inside && !farm?.free && !duel) {
      leave()
      return
    }
    setScreen(null)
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
    const journey = trip.current
    const previousTitle = document.title
    document.title = 'Kukulcán · Guerrero Maya'
    const element = canvas.current!
    const start = requestAnimationFrame(() => {
      try {
        game.current = createGame(element, {
          state: () => state.current,
          journey,
          party: shared ? party : undefined,
          explore(point, saveMap) {
            explored.visit(point)
            if (saveMap) {
              try {
                explored.save(localStorage)
              } catch {
                setStorageError(true)
              }
            }
          },
          checkpoint(next, point) {
            journey.level = next
            journey[next] = point
            saveJourney(journey)
            setLevel(next)
          },
          ledger: () => current.current.ledger,
          farm: () => current.current.farms[active.current],
          account: () => active.current,
          exitFarm: () => game.current?.leaveFarm(),
          inside: setInside,
          panel: openPanel,
          marker: mark,
          nearStation,
          duel: setDuel,
          notice: notify,
          result(win, revision) {
            const owner = active.current
            const defense = current.current.farms[owner]?.free
            game.current?.pause(true)
            void dispatch({ type: 'work', revision, action: { type: 'fight', win } }).then((ok) => {
              if (owner !== active.current) return
              if (ok) openPanel(defense ? (win ? 'saved' : 'damaged') : win ? 'won' : 'lost')
              else {
                setPanel('welcome')
                setScreen('farm')
              }
            })
          },
          journal: () => current.current.journals?.[journey.seed],
          tracked: () => tracked.current,
          pick({ role, index, kind }, position) {
            void dispatch({ type: 'quest', step: 'pick', seed: journey.seed, role, index, position }).then(
              (ok) => {
                const m = current.current.journals?.[journey.seed]?.[role]
                if (!ok || !m) {
                  notify('Revisa tu avance en Misiones.')
                  return
                }
                notify(
                  kind === 'remo'
                    ? 'Remo recuperado · Vuelve con el canoero'
                    : m.picked.length === 3
                      ? '3/3 mazorcas · Vuelve con la milpera'
                      : 'Mazorcas · ' + m.picked.length + '/3',
                )
              },
            )
          },
          talk(host, position) {
            game.current?.pause(true)
            warn('')
            setSpeaker({ host, position })
            notify('')
            setScreen('talk')
          },
          treasure(id, xp) {
            if (current.current.ledger[id]) return
            void dispatch({ type: 'chest', id, xp }).then((ok) => {
              if (ok)
                notify(
                  (xp === 50 ? 'Cofre raro' : xp === 25 ? 'Cofre poco frecuente' : 'Cofre común') +
                    ' · +' +
                    xp +
                    ' XP',
                )
            })
          },
          traveling(value) {
            setTraveling(value)
            if (value) {
              setScreen(null)
              notify('')
            }
          },
          travelError: () => setScreen('travelError'),
          action(id) {
            if (id === 'cofre') {
              if (unlocked(state.current)) {
                journey.portal = true
                setPortal(true)
                saveJourney(journey)
              }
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
          pause: () =>
            setScreen((s) =>
              s === 'farm' && !current.current.farms[active.current]?.free && panelRef.current !== 'land'
                ? s
                : s
                  ? null
                  : 'pause',
            ),
        })
      } catch {
        setError('No se pudo iniciar la escena 3D. Comprueba la aceleración gráfica del navegador.')
      }
    })
    const visibility = () => {
      if (document.hidden) {
        game.current?.checkpoint()
        setScreen((s) => s || 'pause')
      }
    }
    const blur = () => {
      game.current?.input.reset()
      if (game.current?.inFarm()) setScreen((s) => s || 'pause')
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
  }, [retry, save, active, current, dispatch, openPanel, warn, explored, party, shared, saveJourney])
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
    near === 'mazorca'
      ? 'Recoger mazorca'
      : near === 'remo'
        ? 'Recuperar remo'
        : near === 'habitante'
          ? 'Conversar'
          : near === 'parcela'
            ? 'Ver parcela'
            : near === 'portal'
              ? 'Cruzar a la selva'
              : near === 'tesoro'
                ? 'Abrir tesoro'
                : near === 'cofre'
                  ? opened
                    ? portal
                      ? 'Ver recompensa'
                      : 'Abrir cofre'
                    : 'Examinar cofre'
                  : near && near in bottles
                    ? 'Recoger botella'
                    : 'Encender antorcha'
  const guided = !inside && !villages && tracking
  const loadingNow = loading < 100
  return (
    <main className="kuk" lang="es" aria-label="Kukulcán">
      <canvas
        key={retry}
        ref={canvas}
        aria-label={inside ? 'Parcela en 3D' : inJungle ? 'Selva maya en 3D' : 'Templo de Kukulcán en 3D'}
      />
      <div className="kuk-shade" />
      {loadingNow || error ? (
        <div className="kuk-veil">
          <div className="kuk-panel">
            <small>Guerrero Maya</small>
            <h1>{inside ? 'El palenque' : inJungle ? 'La selva maya' : 'El sello del templo'}</h1>
            {error ? (
              <>
                <p role="alert">{error}</p>
                <button
                  className="kuk-primary"
                  onClick={() => {
                    setInside(false)
                    setDuel(null)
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
                <p role="status">
                  Preparando {inJungle ? 'la selva' : 'el templo'} · {loading}%
                </p>
              </>
            )}
            <Link to="/">Volver a la dApp</Link>
          </div>
        </div>
      ) : (
        <>
          <header>
            <div className="kuk-title" hidden={!!duel}>
              <small>
                {icon('gem')} {inside ? 'Nivel 3' : inJungle ? 'Nivel 2' : 'Guerrero Maya'}
              </small>
              <h1>{inside ? 'El palenque' : inJungle ? 'La selva maya' : 'El sello del templo'}</h1>
              <span>
                {inside
                  ? farm?.damage
                    ? 'Reparación pendiente'
                    : farm?.free
                      ? 'Granja y destilería'
                      : 'La parcela ocupada'
                  : inJungle
                    ? farm
                      ? 'Tu parcela está disponible'
                      : count >= 3
                        ? 'Parcela disponible · 150 XP'
                        : Math.min(3, count) + '/3 tesoros raros'
                    : portal
                      ? 'Portal activo · Plaza central'
                      : opened && received
                        ? 'Misión completada · 100 XP de demo'
                        : opened
                          ? 'Regresa al cofre de la plaza'
                          : 'Enciende las tres antorchas'}
              </span>
            </div>
            <div className="kuk-hud" aria-hidden={!!screen} inert={!!screen}>
              {inside ? (
                !duel && farm?.free && <button onClick={() => openPanel('guide')}>Mi parcela</button>
              ) : inJungle ? (
                <button aria-label="XP de la selva" onClick={() => setScreen('pause')}>
                  {icon('gem')}
                  {pending} XP
                </button>
              ) : (
                <span aria-label="Antorchas">
                  {icon('torch')}
                  {progress.lit.length}/3
                </span>
              )}
              {!inside && (
                <button aria-label="Colección" onClick={() => setScreen('collection')}>
                  {icon('bottle')}
                  {progress.found.length}/7
                </button>
              )}
              <button aria-label="Pausa" onClick={() => setScreen('pause')}>
                {icon('pause')}
              </button>
            </div>
          </header>
          {inJungle && !inside && !screen && !traveling && (
            <button className="ka-open" onClick={showMap} aria-label="Abrir mapa">
              {icon('map')}Mapa<kbd>M</kbd>
              {shared && (
                <span className="ka-online" data-state={status}>
                  {status === 'online' ? players + ' en línea' : connectionText[status]}
                </span>
              )}
            </button>
          )}
          {inJungle && !screen && !traveling && !duel && (!inside || farm?.free) && (
            <button
              className={guided ? 'kf-compass kq-guide' : 'kf-compass'}
              onClick={() =>
                guided
                  ? setScreen('quests')
                  : villages && !inside
                    ? toggleGuide()
                    : openPanel(inside ? 'guide' : 'land')
              }
            >
              {guided && <b>{instruction(guided, book[guided]!)}</b>}
              {marker && (inside || villages || guided || (!farm && count < 3)) ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <i style={{ transform: 'rotate(' + marker.angle + 'rad)' }}>↑</i>
                  {marker.goal} · {marker.distance} m{villages && !inside && ' ×'}
                </span>
              ) : farm ? (
                'Entrar a mi parcela →'
              ) : count >= 3 ? (
                'Ver parcela · 150 XP →'
              ) : (
                'Ver parcela'
              )}
            </button>
          )}
          {(storageError || offline) && (
            <div className="kuk-warning">Almacenamiento limitado · El avance podría perderse al salir.</div>
          )}
          <div className="kuk-feedback" role="status">
            {message && <strong>{message}</strong>}
          </div>
          {traveling && (
            <div className="kuk-crossing" role="status">
              <span>{icon('gem')} Cruzando el portal…</span>
            </div>
          )}
          {!screen && !traveling && (
            <>
              {inside && duel && <FightHud duel={duel} hit={(key) => game.current?.strike(key)} />}
              {inside && station && !duel && (
                <button
                  className="kuk-action"
                  onClick={() => (station === 'exit' ? leave() : game.current?.act())}
                >
                  <kbd>E</kbd>
                  {station === 'exit' ? 'Volver a la selva' : stations[station][2]}
                </button>
              )}
              {!inside && near && (
                <button className="kuk-action" onClick={() => game.current?.act()}>
                  <kbd>E</kbd>
                  {prompt}
                </button>
              )}
              {!inside && hint && !near && (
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
              {!duel && (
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
              )}
              {hint && !inside && <span className="kuk-touch">Desliza para mirar</span>}
            </>
          )}
          {screen === 'collection' && (
            <BottleCollection found={progress.found} onResume={() => setScreen(null)} />
          )}
          {screen === 'farm' && (
            <FarmPanel
              key={owner + panel}
              owner={owner}
              panel={panel}
              farm={farm}
              count={count}
              busy={busy}
              offline={offline}
              warning={warning}
              open={openPanel}
              send={send}
              enter={() => void game.current?.enterFarm()}
              leave={leave}
              close={closePanel}
              buy={() => {
                if (!busy && owner && count >= 3) void dispatch({ type: 'buy', seed: initialJourney.seed })
              }}
              fight={() => {
                game.current?.fight()
                setScreen(null)
              }}
              walk={(s) => game.current?.visit(s)}
              connect={
                <>
                  <button
                    disabled={isPending || !connectors.length}
                    onClick={() => connect({ connector: connectors[0] })}
                  >
                    {isPending ? 'Conectando…' : 'Conectar wallet'}
                  </button>
                  {(connectError || !connectors.length) && (
                    <p>Conexión no disponible. Conservas tus tesoros.</p>
                  )}
                </>
              }
            />
          )}
          {screen === 'talk' && speaker && (
            <Conversation
              host={speaker.host}
              book={book}
              seed={initialJourney.seed}
              submit={submit}
              busy={busy}
              warning={warning}
              close={() => setScreen(null)}
            />
          )}
          {screen === 'map' && chart && (
            <JungleMap
              atlas={chart.atlas}
              party={shared ? party : undefined}
              player={chart.player}
              book={book}
              tracked={villages ? null : tracking}
              follow={follow}
              close={() => setScreen(null)}
            />
          )}
          {screen &&
            screen !== 'map' &&
            screen !== 'talk' &&
            screen !== 'collection' &&
            screen !== 'farm' && (
              <div className="kuk-veil">
                <section role="dialog" aria-modal="true" aria-label="Menú de aventura" className="kuk-panel">
                  <button className="kuk-close" aria-label="Cerrar" onClick={() => setScreen(null)}>
                    {icon('close')}
                  </button>
                  <small>Guerrero Maya</small>
                  {screen === 'travelError' && (
                    <>
                      <h2>El portal sigue abierto</h2>
                      <p role="alert">
                        La selva no terminó de cargar. Puedes volver a intentarlo desde el templo.
                      </p>
                      <button className="kuk-primary" onClick={() => void game.current?.travel()}>
                        Reintentar el cruce
                      </button>
                      <button onClick={() => setScreen(null)}>Quedarme en el templo</button>
                      <button onClick={() => window.location.reload()}>Recargar la partida</button>
                    </>
                  )}
                  {screen === 'quests' && (
                    <QuestLog book={book} follow={follow} tracked={villages ? null : tracking} />
                  )}
                  {screen === 'pause' && (
                    <>
                      <h2>En pausa</h2>
                      {inJungle && !inside && (
                        <button onClick={showMap}>{icon('map')}Mapa de la selva</button>
                      )}
                      {inJungle && !inside && (
                        <button onClick={() => setScreen('quests')}>
                          Misiones · {completed}/4 completadas
                        </button>
                      )}
                      {inJungle && !inside && photonId && (
                        <button
                          onClick={() => {
                            saveJourney(trip.current)
                            switchMode()
                          }}
                        >
                          {shared ? 'Volver a mi selva individual' : 'Entrar a la selva multijugador'}
                        </button>
                      )}
                      {inJungle && !inside && (
                        <button onClick={toggleGuide}>
                          {villages ? 'Restaurar brújula' : 'Buscar aldea cercana'}
                        </button>
                      )}
                      {inJungle && !inside && (
                        <button className="kuk-primary" onClick={() => openPanel('land')}>
                          {farm ? 'Mi parcela' : 'Parcela · ' + Math.min(count, 3) + '/3 raros'}
                        </button>
                      )}
                      {inside ? (
                        duel ? (
                          <p>Combate en pausa · F ataca, Espacio esquiva y Q activa Viento.</p>
                        ) : (
                          <>
                            <button onClick={() => openPanel('guide')}>Mi parcela</button>
                            <button onClick={() => openPanel('lots')}>Mis lotes</button>
                          </>
                        )
                      ) : inJungle || portal ? (
                        <section className="kuk-rewards">
                          <small>Selva maya · XP de demo</small>
                          <strong>{pending} XP pendientes</strong>
                          <p>
                            {chestCount === 1 ? '1 cofre abierto' : chestCount + ' cofres abiertos'} ·{' '}
                            {claimed} XP históricos · {Object.keys(world.spent).length * 50} XP usados
                          </p>
                          {pending > 0 &&
                            (address ? (
                              <button
                                className="kuk-primary"
                                disabled={busy || offline}
                                onClick={() => void dispatch({ type: 'claim' })}
                              >
                                Reclamar {pending} XP · {address.slice(0, 6)}…{address.slice(-4)}
                              </button>
                            ) : (
                              <>
                                <button
                                  disabled={isPending || !connectors.length}
                                  onClick={() => connect({ connector: connectors[0] })}
                                >
                                  {isPending ? 'Conectando…' : 'Conectar wallet para reclamar'}
                                </button>
                                {(connectError || !connectors.length) && (
                                  <p role="alert">Conexión no disponible. Tus XP siguen pendientes.</p>
                                )}
                              </>
                            ))}
                          {pending > 0 && <p>Solo en este navegador. Sin transacciones.</p>}
                        </section>
                      ) : (
                        <p>Explora la estatua, los pilares y la terraza. El calendario marca cada llama.</p>
                      )}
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
                      {inside ? (
                        <button onClick={leave}>Volver a la selva</button>
                      ) : inJungle ? (
                        <button onClick={() => void game.current?.travel()}>
                          {icon('back')} Volver al templo
                        </button>
                      ) : (
                        <button onClick={() => setScreen('reset')}>Repetir misión</button>
                      )}
                      <Link to="/">{icon('back')} Volver a la dApp</Link>
                    </>
                  )}
                  {screen === 'reset' && (
                    <>
                      <h2>¿Repetir misión?</h2>
                      <p>
                        Se apagarán las antorchas y el cofre se cerrará. Conservarás tu colección y los XP de
                        esta sesión. El portal se reactivará al abrir el cofre. Tu progreso en la selva se
                        conservará.
                      </p>
                      <button
                        className="kuk-primary"
                        onClick={() => {
                          trip.current.portal = false
                          setPortal(false)
                          trip.current.temple = { ...start }
                          saveJourney(trip.current)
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
                          <p className="kuk-unlocked">
                            Portal activo en la plaza. Acércate al círculo de jade y elige «Cruzar a la
                            selva».
                          </p>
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
