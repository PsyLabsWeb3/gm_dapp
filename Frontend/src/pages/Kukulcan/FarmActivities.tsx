import { useState } from 'react'
import {
  agaves,
  botany,
  units,
  growthTime,
  title,
  wait,
  classes,
  clock,
  capacity,
  duration,
  growth,
  minutes,
  orderProblem,
  stages,
  type Farm,
  type Work,
  type Lot,
} from '../../game/farm/model'
import { BottleStudio } from './BottleCollection'

export type Controls = { f: Farm; now: number; send: (a: Work) => void }
export function Crops({ f, now, send }: Controls) {
  const [kind, choose] = useState(0)
  return (
    <>
      <label>
        Hijuelo del vivero
        <select value={kind} onChange={(e) => choose(+e.target.value)}>
          {agaves.slice(0, f.known).map((name, i) => (
            <option key={name} value={i}>
              {name} · {minutes[i] * (f.irrigation ? 0.75 : 1)} min
            </option>
          ))}
        </select>
      </label>
      <p>
        <i>{botany[kind][0]}</i> · {botany[kind][1]}
      </p>
      <div className="kf-grid">
        {f.plots.map((p, i) => {
          const g = p ? growth(p, now) : 0
          return (
            <button
              key={i}
              disabled={!!p && (g < 1 || !f.tool)}
              onClick={() => send(p ? { type: 'harvest', index: i } : { type: 'plant', index: i, kind })}
            >
              <small>Surco {i + 1}</small>
              <b>{p ? agaves[p.kind] : 'Plantar ' + agaves[kind]}</b>
              {p && (
                <>
                  <progress value={g} max={1} />
                  {g === 1 ? (f.tool ? 'Cosechar' : 'Necesitas la coa') : wait(growthTime(p) * (1 - g))}
                </>
              )}
            </button>
          )
        })}
      </div>
      {f.irrigation && <b>Riego activo · Nuevas siembras un 25 % más rápidas</b>}
      <p>El vivero repone los hijuelos gratis. Los tiempos son del juego y avanzan aunque cierres la dApp.</p>
    </>
  )
}

export function RecipePicker({ f, send, queue = false }: Controls & { queue?: boolean }) {
  const [kind, choose] = useState(
    Math.max(
      0,
      f.stock.findIndex((n) => n > 0),
    ),
  )
  const [rested, rest] = useState(false)
  const [count, qty] = useState(1)
  const recipe = { kind, rested }
  const problem = queue
    ? orderProblem(f, recipe, count)
    : !f.stock[kind]
      ? 'Cosecha una piña de ' + agaves[kind] + '.'
      : rested && !f.wood
        ? 'Falta una rama para la barrica.'
        : ''
  return (
    <div className="kf-card">
      <small>{queue ? 'Pedido automático' : 'Receta manual'}</small>
      <label>
        Agave
        <select value={kind} onChange={(e) => choose(+e.target.value)}>
          {agaves.slice(0, f.known).map((name, i) => (
            <option key={name} value={i}>
              {name} · {units(f.stock[i], 'piña')}
            </option>
          ))}
        </select>
      </label>
      <label>
        Clase
        <select value={+rested} onChange={(e) => rest(!!+e.target.value)}>
          <option value="0">Joven</option>
          <option value="1">Reposado</option>
        </select>
      </label>
      {queue && (
        <label>
          Lotes
          <select value={count} onChange={(e) => qty(+e.target.value)}>
            {[1, 2, 3].slice(0, capacity(f)).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      <p>
        Reserva de {count} {count === 1 ? 'piña' : 'piñas'}
        {rested ? ' y ' + units(count, 'rama') + ' para el reposo simulado' : ''}
        {queue ? ' · ' + (duration(recipe) * count) / 60000 + ' min' : ''}
      </p>
      <button
        className="kuk-primary"
        disabled={!!problem}
        onClick={() => send(queue ? { type: 'order', recipe, count } : { type: 'begin', recipe })}
      >
        {queue ? 'Añadir a la cola' : 'Iniciar lote'}
      </button>
      {problem && <p>{problem}</p>}
    </div>
  )
}
export function Orders(props: Controls) {
  const { f, now, send } = props,
    time = clock(f, now)
  return (
    <>
      <p>
        {f.orders.length} de {capacity(f)} espacios ocupados ·{' '}
        {f.damage === 'Molino' ? 'En pausa hasta reparar el molino' : 'La cola avanza aunque salgas'}
      </p>
      {f.orders.map((o, i) => (
        <div className="kf-card" key={o.end}>
          <b>
            {i + 1} · {title(o)}
          </b>
          <progress value={Math.max(0, time - o.start)} max={o.end - o.start} />
          <span>
            {time >= o.end ? 'Listo' : (time < o.start ? 'En cola · ' : 'En proceso · ') + wait(o.end - time)}
          </span>
        </div>
      ))}
      {f.orders[0]?.end <= time && (
        <button className="kuk-primary" onClick={() => send({ type: 'collect' })}>
          Recoger lotes listos
        </button>
      )}
      {capacity(f) ? (
        <RecipePicker {...props} queue />
      ) : (
        <p>
          Instala las seis mejoras para preparar pedidos automáticos. Con tres lotes terminados podrás
          encargar hasta tres a la vez.
        </p>
      )}
    </>
  )
}
export function Lesson({ f, send }: Controls) {
  const b = f.batch!
  const [progress, set] = useState(0)
  const [tip, hint] = useState('')
  const [label, name] = useState('')
  const game = [
    {
      prompt: 'La coa corta las pencas. Elige el corazón de la planta y después su herramienta.',
      answers: ['Piña madura', 'Coa'],
      other: 'Hijuelo',
    },
    {
      prompt: 'Ordena las etapas. El horno ocupa el lugar intermedio.',
      answers: ['Jima', 'Cocción', 'Molienda'],
      other: 'Etiqueta',
    },
    {
      prompt: 'La molienda rompe las fibras. Alterna los lados de la rueda, empezando a la izquierda.',
      answers: ['Izquierda', 'Derecha', 'Izquierda', 'Derecha'],
      other: 'Detener',
    },
    {
      prompt: 'Ordena el cambio que observas en la tina, desde los jugos hasta el final de la fermentación.',
      answers: ['Mosto', 'Burbujas', 'Mosto fermentado'],
      other: 'Botella',
    },
    {
      prompt: 'Sigue la transformación en el alambique. El vapor se condensa en gotas.',
      answers: ['Vapor', 'Gotas'],
      other: 'Pencas',
    },
    {
      prompt: 'Arma la etiqueta. Selecciona primero el agave y después la clase.',
      answers: [agaves[b.kind], classes[+b.rested]],
      other: classes[+!b.rested],
    },
  ][b.step]
  const options = [...new Set([game.other, ...game.answers.slice(1), game.answers[0]])]
  const done = progress === game.answers.length
  const [rhythm, beat] = useState(0)
  function finish(automatic: boolean) {
    send({ type: 'step', automatic })
  }
  return (
    <div className="kf-card">
      <small>
        Paso {b.step + 1} de 6 · {stages[b.step]}
      </small>
      <b>{title(b)}</b>
      <p>{game.prompt}</p>
      <div className="kf-steps">
        {game.answers.map((v, i) => (
          <span key={i}>{progress > i ? v : '◇'}</span>
        ))}
      </div>
      {b.step === 2 && !done && (
        <div className="kf-card">
          <span>
            Reto de ritmo · Marca cuatro golpes cuando la aguja cruce el centro, o alterna los botones de
            abajo sin límite de tiempo.
          </span>
          <div className="kf-meter" aria-hidden="true">
            <i />
          </div>
          <button
            onClick={(e) => {
              const track = e.currentTarget.previousElementSibling!
              const r = track.getBoundingClientRect()
              const x = track.firstElementChild!.getBoundingClientRect().x - r.x
              if (Math.abs(x / r.width - 0.5) < 0.2) {
                if (rhythm === 3) {
                  set(4)
                  hint('')
                } else {
                  beat(rhythm + 1)
                  hint('¡Buen ritmo!')
                }
              } else hint('Espera a que la aguja entre en la zona de jade.')
            }}
          >
            Golpear · {rhythm}/4
          </button>
        </div>
      )}
      {!done ? (
        <div className="kf-row">
          {options.map((v) => (
            <button
              key={v}
              onClick={() => {
                if (v !== game.answers[progress]) {
                  hint('Pista · Busca «' + game.answers[progress] + '». Tu lote sigue intacto.')
                  return
                }
                hint('')
                set(progress + 1)
              }}
            >
              {v}
            </button>
          ))}
        </div>
      ) : (
        <>
          {b.step === 5 && (
            <input
              aria-label="Nombre de la etiqueta"
              maxLength={32}
              placeholder="Nombre de tu lote (opcional)"
              value={label}
              onChange={(e) => name(e.target.value)}
            />
          )}
          <button
            className="kuk-primary"
            onClick={() => send({ type: 'step', automatic: false, name: label })}
          >
            {b.step === 5 ? 'Embotellar' : 'Completar ' + stages[b.step].toLowerCase()}
          </button>
        </>
      )}
      {tip && <span role="status">{tip}</span>}
      {b.step < f.machines && <button onClick={() => finish(true)}>Usar mejora automática</button>}
    </div>
  )
}
function Card({ lot }: { lot: Lot }) {
  return (
    <div className="kf-card">
      <small>
        Lote {lot.id} · {lot.auto ? 'Pedido' : 'Taller'}
      </small>
      <b>{lot.name}</b>
      <span>Agave · {agaves[lot.kind]}</span>
      <span>Clase · {classes[+lot.rested]}</span>
      <span>Categoría de juego · Mezcal</span>
      <span>{new Date(lot.date).toLocaleString('es-MX')}</span>
    </div>
  )
}
export function Archive({ f, send }: Controls) {
  const [id, select] = useState(f.lots.length)
  const [other, compare] = useState(0)
  const lot = f.lots[id - 1]
  if (!lot)
    return (
      <p>Aquí verás las botellas que produzcas en la parcela. Tu colección del templo se conserva aparte.</p>
    )
  const options = f.lots.map((l) => (
    <option key={l.id} value={l.id}>
      #{l.id} · {l.name}
    </option>
  ))
  return (
    <>
      <label>
        Inspeccionar
        <select
          value={id}
          onChange={(e) => {
            select(+e.target.value)
            compare(0)
          }}
        >
          {options}
        </select>
      </label>
      <div className="kuk-detail">
        <BottleStudio key={id} id={lot.rested ? 'reposado' : 'joven'} />
        <div className="kf-card">
          <Card lot={lot} />
          <form
            key={id}
            onSubmit={(e) => {
              e.preventDefault()
              send({ type: 'label', id, name: String(new FormData(e.currentTarget).get('label')) })
            }}
          >
            <input aria-label="Etiqueta" name="label" defaultValue={lot.name} required maxLength={32} />
            <button>Guardar nombre</button>
          </form>
          <p>El modelo 3D ilustra el envase. La ficha identifica tu receta.</p>
        </div>
      </div>
      {f.lots.length > 1 && (
        <label>
          Comparar con
          <select value={other} onChange={(e) => compare(+e.target.value)}>
            <option value="0">Elige otro lote</option>
            {options.filter((o) => o.props.value !== id)}
          </select>
        </label>
      )}
      {other > 0 && (
        <div className="kf-pair">
          <Card lot={lot} />
          <Card lot={f.lots[other - 1]} />
        </div>
      )}
    </>
  )
}
