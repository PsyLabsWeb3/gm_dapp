import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react'
import type { Atlas, Point } from '../../game/progress/atlas'
import { objectives } from '../../game/progress/atlas'
import type { Location } from '../../game/progress/journey'
import { distance, instruction, quests, roles, type Journal, type Role } from '../../game/progress/quests'
import { drawAtlas, scaleFor, symbols, type View } from './cartography'
import { alias, createPresence, type Presence } from '../../game/network/presence'
import { connectionText } from './useParty'
import './atlas.css'

const offline = createPresence()

type Props = {
  party?: Presence
  atlas: Atlas
  player: Location
  book: Journal
  tracked: Role | null
  follow: (role: Role) => void
  close: () => void
}
function symbol(kind: keyof typeof symbols) {
  return (
    <svg className={'ka-' + kind} aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
      <path d={symbols[kind]} />
    </svg>
  )
}
function bearing(player: Point, p: Point) {
  const angle = Math.atan2(p.x - player.x, player.z - p.z)
  return distance(player, p) < 1
    ? ''
    : ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][(Math.round((angle * 4) / Math.PI) + 8) % 8]
}
const limit = (n: number) => Math.min(3, Math.max(0.28, n))
const middle = (points: Point[]) => ({
  x: points.reduce((n, p) => n + p.x, 0) / points.length,
  z: points.reduce((n, p) => n + p.z, 0) / points.length,
})

export function JungleMap({ party, atlas, player, book, tracked, follow, close }: Props) {
  const store = party ?? offline
  const { me, others, status } = useSyncExternalStore(store.subscribe, store.read)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const [view, setView] = useState<View>({ ...player, zoom: 1 })
  const [tab, selectTab] = useState(tracked ? 'quests' : 'places')
  const tasks = tab === 'quests'
  const goals = useMemo(() => objectives(atlas.seed, book), [atlas.seed, book])
  const jobs = roles.filter((role) => book[role] && !book[role].done)
  const places = useMemo(
    () => [...atlas.places].sort((a, b) => distance(player, a) - distance(player, b)),
    [atlas, player],
  )
  const [dimensions, resize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    drawAtlas(canvas.current!, atlas, player, goals, tracked, view)
  }, [atlas, player, goals, tracked, view, dimensions])
  const scale = scaleFor(dimensions.width, dimensions.height, view.zoom)
  function focus(point: Point, zoom = 1.4) {
    setView({ ...point, zoom })
  }
  function zoomBy(amount: number) {
    setView((v) => ({ ...v, zoom: limit(v.zoom * amount) }))
  }
  function drag(e: PointerEvent<HTMLCanvasElement>) {
    const active = pointers.current
    if (!active.has(e.pointerId)) return
    const before = [...active.values()]
    active.set(e.pointerId, { x: e.clientX, z: e.clientY })
    const after = [...active.values()]
    const a = middle(before),
      b = middle(after)
    const el = e.currentTarget
    const rect = el.getBoundingClientRect()
    const dx = a.x - rect.left - rect.width / 2,
      dz = a.z - rect.top - rect.height / 2
    const ratio =
      before.length === 2 ? distance(after[0], after[1]) / Math.max(1, distance(before[0], before[1])) : 1
    setView((v) => {
      const zoom = limit(v.zoom * ratio)
      const old = scaleFor(rect.width, rect.height, v.zoom),
        next = scaleFor(rect.width, rect.height, zoom)
      return {
        zoom,
        x: v.x + dx / old - (dx + b.x - a.x) / next,
        z: v.z + dz / old - (dz + b.z - a.z) / next,
      }
    })
  }
  return (
    <div className="kuk-veil ka-wrap">
      <section className="ka" role="dialog" aria-modal="true" aria-label="Mapa de la selva">
        <div className="ka-title">
          <div>
            <small>Nivel 2 · Exploración</small>
            <h2>Mapa de la selva</h2>
          </div>
          <button aria-label="Cerrar mapa" autoFocus onClick={close}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="m6 6 12 12M6 18 18 6" />
            </svg>
          </button>
        </div>
        <div className="ka-sheet">
          <canvas
            ref={canvas}
            aria-label="Terreno explorado con tu ubicación, los ríos, los puentes y los objetivos de misión"
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              pointers.current.set(e.pointerId, { x: e.clientX, z: e.clientY })
            }}
            onPointerMove={drag}
            onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
            onWheel={(e) => zoomBy(Math.exp(-e.deltaY * 0.0015))}
          />
          {others.map((peer) => {
            const x = dimensions.width / 2 + (peer.x - view.x) * scale
            const y = dimensions.height / 2 + (peer.z - view.z) * scale
            if (x < 0 || x > dimensions.width || y < 0 || y > dimensions.height) return null
            return (
              <div className="ka-peer" key={peer.id} style={{ left: x, top: y }}>
                <i style={{ transform: 'rotate(' + -peer.yaw + 'rad)' }} />
                <b>{alias(peer.id)}</b>
              </div>
            )
          })}
          <svg aria-hidden="true" className="ka-north" viewBox="0 0 72 84">
            <text x="36" y="14" fill="#ffe3a6" textAnchor="middle" fontFamily="Georgia" fontSize="15">
              N
            </text>
            <g transform="translate(36 49)" stroke="#edcf8e" fill="#133536">
              <circle r="22" strokeWidth="1.4" />
              <circle r="19" strokeWidth=".6" />
              {[0, 90, 180, 270].map((a) => (
                <g key={a} transform={'rotate(' + a + ')'}>
                  <path d="M0 -29 6 0H-6Z" />
                  <path fill="#f5d599" d="M0 -29 0 0H-6Z" />
                </g>
              ))}
              <circle r="4" fill="#88edce" />
            </g>
          </svg>
          <div className="ka-tools">
            <button onClick={() => zoomBy(1.35)} aria-label="Acercar" disabled={view.zoom >= 3}>
              +
            </button>
            <button onClick={() => zoomBy(1 / 1.35)} aria-label="Alejar" disabled={view.zoom <= 0.28}>
              −
            </button>
            <button onClick={() => focus(player, 1)} aria-label="Centrar en mi ubicación">
              <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth={1.8} aria-hidden="true">
                <circle cx="12" cy="12" r="7" />
                <circle cx="12" cy="12" r="2" fill="currentColor" />
                <path d="M12 1v5m0 12v5M1 12h5m12 0h5" />
              </svg>
            </button>
          </div>
        </div>
        <aside>
          <button className="ka-here" onClick={() => focus(player, 1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
              <path d="M12 2 21 22 12 18 3 22Z" />
            </svg>
            Tu ubicación{' '}
            <span>
              X {Math.round(player.x)} · Z {Math.round(player.z)}
            </span>
          </button>
          <div className="ka-tabs">
            <button aria-pressed={tab === 'places'} onClick={() => selectTab('places')}>
              Lugares · {places.length}
            </button>
            <button aria-pressed={tasks} onClick={() => selectTab('quests')}>
              Misiones · {jobs.length}
            </button>
            {party && (
              <button
                className="ka-players"
                aria-pressed={tab === 'players'}
                onClick={() => selectTab('players')}
              >
                En línea · {me ? others.length + 1 : 0}
              </button>
            )}
          </div>
          <div className="ka-list" key={tab}>
            {tab === 'players' ? (
              <>
                <p>{me ? 'Tú · ' + alias(me) : connectionText[status]}</p>
                {others.map((peer) => (
                  <button key={peer.id} onClick={() => focus(peer)}>
                    <span className="ka-blue" />
                    {alias(peer.id)}
                    <i>
                      {Math.round(distance(player, peer))} m {bearing(player, peer)}
                    </i>
                  </button>
                ))}
                {!!me && !others.length && <p>Aún no hay otros jugadores en la selva.</p>}
              </>
            ) : tasks ? (
              jobs.length ? (
                jobs.map((role) => {
                  const points = goals
                    .filter((p) => p.role === role)
                    .sort((a, b) => distance(a, player) - distance(b, player))
                  return (
                    <div className="ka-job" key={role}>
                      <button onClick={() => focus(middle(points), points.length > 1 ? 2 : 1.45)}>
                        {symbol('task')}
                        <span>
                          {quests[role].title}
                          <em>{instruction(role, book[role]!)}</em>
                        </span>
                        <i>{Math.round(distance(player, points[0]))} m</i>
                      </button>
                      <button onClick={() => follow(role)}>
                        {role === tracked ? 'Continuar misión' : 'Seguir con la brújula'}
                      </button>
                    </div>
                  )
                })
              ) : (
                <p>
                  {roles.every((r) => book[r]?.done)
                    ? 'Completaste las cuatro misiones.'
                    : 'Habla con los aldeanos para recibir encargos. Aquí verás los que tengas activos.'}
                </p>
              )
            ) : (
              places.map((p) => (
                <button key={p.kind + ':' + p.x + ':' + p.z} onClick={() => focus(p)}>
                  {symbol(p.kind)}
                  <span>
                    {p.name}
                    <em>{p.kind === 'village' ? 'Aldea' : p.opened ? 'Cofre abierto' : 'Cofre por abrir'}</em>
                  </span>
                  <i>
                    {Math.round(distance(player, p))} m {bearing(player, p)}
                  </i>
                </button>
              ))
            )}
            {tab === 'places' && !places.length && (
              <p>Acércate a una aldea o a unas ruinas para registrarlas.</p>
            )}
          </div>
          <p className="ka-tip">
            Al caminar revelas la selva. Los objetivos pueden estar en zonas aún sin explorar.
          </p>
        </aside>
        <div className="ka-legend">
          <span>{symbol('village')} Aldea</span>
          <span>{symbol('temple')} Templo</span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#77d2d4" strokeWidth={2.4}>
              <path d="M2 8Q7 4 12 8T22 8M2 15Q7 11 12 15T22 15" />
            </svg>{' '}
            Río
          </span>
          <span>{symbol('task')} Objetivo</span>
          {party && (
            <span>
              <span className="ka-blue" /> Jugador
            </span>
          )}
          <span>
            <i /> Sin explorar
          </span>
        </div>
      </section>
    </div>
  )
}
