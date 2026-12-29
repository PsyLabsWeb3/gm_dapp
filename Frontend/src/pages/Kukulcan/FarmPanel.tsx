import { useEffect, useState, type ReactNode } from 'react'
import {
  agaves,
  botany,
  units,
  title,
  wait,
  minutes,
  rank,
  ranks,
  stages,
  type Farm,
  type Work,
} from '../../game/farm/model'
import {
  objective,
  route,
  stationIds,
  stations,
  type Panel,
  type Station,
  type Strike,
  type Duel,
} from '../../game/farm/navigation'
import { Archive, Crops, Lesson, Orders, RecipePicker, type Controls } from './FarmActivities'
import './farm.css'

type Menu = {
  panel: Panel
  farm?: Farm
  owner: string
  count: number
  busy: boolean
  warning: string
  offline: boolean
  connect: ReactNode
  close: () => void
  open: (panel: Panel) => void
  buy: () => void
  enter: () => void
  leave: () => void
  fight: () => void
  send: (a: Work) => void
  walk: (s: Station) => void
}
const stories = {
  welcome: [
    'La parcela ocupada',
    'Un nahual custodia el palenque. Libera la tierra para empezar tu primera cosecha.',
  ],
  lost: [
    'El nahual resiste',
    'La parcela sigue siendo tuya. Puedes intentarlo cuantas veces quieras sin gastar XP.',
  ],
  won: [
    'La tierra es tuya',
    'Encuentra los suministros, fabrica una coa en el taller y cosecha el Espadín maduro.',
  ],
  saved: ['Parcela defendida', 'Resguardaste la cosecha. Ganaste cuatro ramas y tres piedras.'],
  damaged: [
    'Una defensa caída',
    'Tus agaves y tus lotes están a salvo. Reúne dos ramas y una piedra para reparar el daño en el taller.',
  ],
}
const names = {
  guide: 'Mi parcela',
  book: 'Códice del agave',
  lots: 'Mis lotes',
  queue: 'Producción',
  land: 'El claro de jade',
}
function guide(f: Farm, now: number) {
  const [s, goal] = objective(f, now)
  return goal + ' · ' + stations[s][2]
}
function Bench({ f, send }: Controls) {
  const cost = f.wood >= 2 && f.stone >= 1
  return (
    <>
      {f.damage && (
        <button className="kuk-primary" disabled={!cost} onClick={() => send({ type: 'repair' })}>
          Reparar · {f.damage} · 2 ramas y 1 piedra
        </button>
      )}
      {!f.tool ? (
        <>
          <p>La coa sirve para separar las pencas y obtener la piña. Reúne materiales en el depósito.</p>
          <button className="kuk-primary" disabled={!cost} onClick={() => send({ type: 'tool' })}>
            Fabricar coa · 2 ramas y 1 piedra
          </button>
        </>
      ) : (
        <b>Coa equipada</b>
      )}
      {f.irrigation ? (
        <b>Riego instalado · −25 % de tiempo en nuevas siembras</b>
      ) : (
        !!f.lots.length && (
          <button disabled={f.wood < 3 || f.stone < 2} onClick={() => send({ type: 'irrigation' })}>
            Instalar riego · 3 ramas y 2 piedras
          </button>
        )
      )}
      {f.known < 6 && (
        <button
          disabled={f.lots.length < f.known || !f.wood || !f.stone}
          onClick={() => send({ type: 'discover' })}
        >
          Descubrir {agaves[f.known]} · {f.known} {f.known === 1 ? 'lote' : 'lotes'}, 1 rama y 1 piedra
        </button>
      )}
      <small>Planos · {f.learned}/6</small>
      <div className="kf-steps">
        {stages.map((s, i) => (
          <span key={s} className={i < f.machines ? 'built' : ''}>
            {i < f.machines ? '✓ ' : i < f.learned ? '◇ ' : '· '}
            {s}
          </span>
        ))}
      </div>
      {f.machines < f.learned ? (
        <button disabled={!cost} onClick={() => send({ type: 'improve' })}>
          Mejorar {stages[f.machines].toLowerCase()} · 2 ramas y 1 piedra
        </button>
      ) : (
        <p>
          {f.machines === 6
            ? 'Todas las estaciones están automatizadas.'
            : 'Completa una etapa manual para aprender su plano.'}
        </p>
      )}
      <p>
        Instala las seis mejoras en orden para abrir la cola. Termina tres lotes para llegar a Maestro
        ancestral.
      </p>
    </>
  )
}

function Codex({ f }: { f: Farm }) {
  return (
    <>
      <div className="kf-card">
        <b>Agave, categoría y clase</b>
        <p>
          Espadín identifica al maguey. La categoría depende de cómo se elabora el mezcal y puede ser Mezcal,
          Mezcal Artesanal o Mezcal Ancestral. La clase describe su tratamiento posterior. En el juego puedes
          elegir Joven o simular un reposo en madera para obtener Reposado.
        </p>
        <p>
          La piña es el corazón de la planta. Compara tu lote con la botella de Espadín y Tepeztate del
          templo. Un ensamble reúne más de un maguey.
        </p>
      </div>
      <div className="kf-grid">
        {agaves.map((a, i) => (
          <div className="kf-card" key={a}>
            <b>{a}</b>
            <i>{botany[i][0]}</i>
            <p>{botany[i][1]}</p>
            <span>
              {i < f.known ? minutes[i] + ' min · ' + units(f.stock[i], 'piña') : 'Investiga en el taller'}
            </span>
          </div>
        ))}
      </div>
      <p>
        Los nombres de los magueyes pueden variar según la comunidad. Los tiempos, rangos y recetas están
        simplificados para el juego. No representan tiempos de cultivo o elaboración reales.
      </p>
      <div className="kf-row">
        <a href="https://www.mdpi.com/3042-4526/2/2/20" target="_blank" rel="noopener noreferrer">
          Agaves de Oaxaca · Apéndice A ↗
        </a>
        <a
          href="https://www.biodiversidad.gob.mx/diversidad/alimentos/magueyes"
          target="_blank"
          rel="noopener noreferrer"
        >
          Magueyes · CONABIO ↗
        </a>
        <a
          href="https://dof.gob.mx/normasOficiales/6437/seeco11_C/seeco11_C.html"
          target="_blank"
          rel="noopener noreferrer"
        >
          NOM-070 · 4.2 y 4.5 ↗
        </a>
      </div>
    </>
  )
}
function Workshop(props: Menu & Controls) {
  const { panel, f, now, send, open, walk } = props
  const b = f.batch,
    station = b && route[b.step]
  const target = objective(f, now)[0]
  const active = b && station === panel
  return (
    <>
      <div className="kf-inventory">
        <span>{units(f.wood, 'rama')}</span>
        <span>{units(f.stone, 'piedra')}</span>
        <span>
          {units(
            f.stock.reduce((a, n) => a + n, 0),
            'piña',
          )}
        </span>
        <span>
          {f.lots.length} {f.lots.length === 1 ? 'lote' : 'lotes'}
        </span>
      </div>
      {panel === 'guide' && (
        <>
          <div className="kf-card">
            <small>{ranks[rank(f)]}</small>
            <strong>{guide(f, now)}</strong>
            {b && (
              <p>
                {title(b)} · {stages[b.step]}
              </p>
            )}
            <button className="kuk-primary" onClick={() => walk(target)}>
              Ir a {stations[target][2]}
            </button>
          </div>
          <div className="kf-grid">
            {stationIds
              .filter((k) => k !== 'exit')
              .map((k) => (
                <button key={k} onClick={() => walk(k)}>
                  {stations[k][2]}
                </button>
              ))}
          </div>
          {!!f.lots.length && !f.damage && (
            <button onClick={props.fight}>Defender ahora · Desafiar al nahual</button>
          )}
          <button onClick={props.leave}>Volver a la selva</button>
        </>
      )}
      {panel === 'gather' && (
        <>
          <p>
            El depósito se renueva cada 45 segundos. Las ramas y las piedras sirven para herramientas, mejoras
            y reparaciones.
          </p>
          <button
            className="kuk-primary"
            disabled={f.supplies > now}
            onClick={() => send({ type: 'gather' })}
          >
            {f.supplies > now ? 'Vuelve en ' + wait(f.supplies - now) : 'Recoger 5 ramas y 3 piedras'}
          </button>
        </>
      )}
      {panel === 'workshop' && <Bench {...props} />}
      {active && <Lesson key={b.step} {...props} />}
      {panel === 'field' && !active && (
        <>
          <Crops {...props} />
          {f.stock.some(Boolean) && !b && <RecipePicker {...props} />}
        </>
      )}
      {panel === 'cellar' && !active && (
        <>
          <button className="kuk-primary" onClick={() => open('lots')}>
            Inspeccionar botellas
          </button>
          <button onClick={() => open('queue')}>Pedidos · {f.orders.length}</button>
        </>
      )}
      {panel === 'book' && <Codex f={f} />}
      {panel === 'lots' && <Archive {...props} />}
      {panel === 'queue' && <Orders {...props} />}
      {route.includes(panel as Station) && !active && panel !== 'field' && panel !== 'cellar' && (
        <p>
          {b ? 'El lote espera en ' + stations[station!][2] + '.' : 'Inicia un lote en los surcos de agave.'}
        </p>
      )}
      {panel !== 'guide' && !active && panel !== target && (
        <button className="kf-next" onClick={() => walk(target)}>
          Ir a {stations[target][2]} · {objective(f, now)[1]} →
        </button>
      )}
      <nav className="kf-row">
        {(['guide', 'book', 'lots', 'queue'] as const)
          .filter((k) => k !== panel)
          .map((k) => (
            <button key={k} onClick={() => open(k)}>
              {names[k]}
            </button>
          ))}
      </nav>
    </>
  )
}
export function FarmPanel(props: Menu) {
  const { panel, farm: f, owner, count, warning, busy, close, enter, leave, open } = props
  const [now, tick] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const story = panel in stories ? stories[panel as keyof typeof stories] : null
  const heading = story
    ? panel === 'welcome' && f?.free
      ? 'El palenque'
      : story[0]
    : panel in names
      ? names[panel as keyof typeof names]
      : stations[panel as Station][2]
  const short = owner && owner.slice(0, 6) + '…' + owner.slice(-4)
  const challenge = panel === 'lost' || (panel === 'welcome' && !f?.free)
  return (
    <div className="kuk-veil">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        className={'kuk-panel kf-panel ' + (panel === 'lots' ? 'kf-wide' : '')}
      >
        <button aria-label="Cerrar" className="kuk-close" onClick={challenge ? leave : close}>
          ×
        </button>
        <small>Nivel 3 · {short || 'Guerrero Maya'}</small>
        <h2>{heading}</h2>
        {warning && <p role="alert">{warning}</p>}
        <fieldset disabled={busy}>
          {panel === 'land' ? (
            <>
              <div className="kf-deed">
                <small>Parcela NFT · Demo local</small>
                <strong>{f ? 'Parcela adquirida' : '150 XP'}</strong>
                <div className="kf-gems" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <i key={i} className={f || count > i ? 'lit' : ''} />
                  ))}
                </div>
                {f ? (
                  <b>{f.free ? 'Palenque activo' : 'Hay un nahual en tu tierra'}</b>
                ) : (
                  <b>{Math.min(count, 3)} de 3 cofres raros</b>
                )}
              </div>
              {f ? (
                <button className="kuk-primary" onClick={enter}>
                  Entrar a mi parcela
                </button>
              ) : (
                <>
                  <p>
                    Reúne tres tesoros de 50 XP de templos distintos en esta selva. Se aceptan los pendientes
                    y los reclamados con tu wallet. Los XP del primer nivel se conservan aparte.
                  </p>
                  <p>
                    El canje consume exactamente tres cofres y crea una parcela simulada en este navegador.
                    Sin firmas, pagos ni transacciones en la red.
                  </p>
                  {owner ? (
                    <button className="kuk-primary" disabled={count < 3 || props.offline} onClick={props.buy}>
                      Confirmar parcela · 150 XP
                    </button>
                  ) : (
                    props.connect
                  )}
                </>
              )}
              <button onClick={close}>Seguir explorando</button>
            </>
          ) : story && f ? (
            <>
              <p>{panel === 'welcome' && f.free ? guide(f, now) : story[1]}</p>
              {challenge && (
                <>
                  <div className="kf-card">
                    <b>F · Atacar cerca del nahual</b>
                    <b>Espacio · Esquivar la embestida</b>
                    <b>Q · Disipar sombras con Viento</b>
                  </div>
                  <p>También puedes tocar los botones de combate. Si pierdes, vuelve a intentarlo gratis.</p>
                </>
              )}
              {f.damage && <b>Daño · {f.damage}</b>}
              <button className="kuk-primary" onClick={challenge ? props.fight : close}>
                {challenge
                  ? panel === 'lost'
                    ? 'Reintentar gratis'
                    : 'Enfrentar al nahual'
                  : 'Recorrer mi parcela'}
              </button>
              {f.free && <button onClick={() => open('guide')}>Abrir guía</button>}
              <button onClick={leave}>Volver a la selva</button>
            </>
          ) : f?.free ? (
            <Workshop {...props} f={f} now={now} />
          ) : null}
        </fieldset>
      </section>
    </div>
  )
}
export function FightHud({ duel: d, hit }: { duel: Duel; hit: (k: Strike) => void }) {
  return (
    <>
      <div className="kf-life">
        <div>
          <span>Kukulcán · {d.hp}</span>
          <progress max={100} value={d.hp} />
        </div>
        <div>
          <span>Nahual · {d.foe}</span>
          <progress max={100} value={d.foe} />
        </div>
        <b>{d.message}</b>
      </div>
      <div className="kf-controls">
        {(['wind', 'dodge', 'attack'] as const).map((key, i) => (
          <button
            key={key}
            disabled={d[key] > 0}
            onClick={(e) => {
              e.currentTarget.blur()
              hit(key)
            }}
          >
            <kbd>{['Q', 'Espacio', 'F'][i]}</kbd>
            {d[key] > 0 ? d[key].toFixed(1) + ' s' : ['Viento', 'Esquivar', 'Atacar'][i]}
          </button>
        ))}
      </div>
    </>
  )
}
