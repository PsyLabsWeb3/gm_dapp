import { useState } from 'react'
import {
  home,
  names,
  quests,
  roles,
  ready,
  recipient,
  sameHost,
  instruction,
  type Host,
  type Role,
  type Journal,
} from '../../game/progress/quests'

const voices = {
  milpera: {
    hello: 'Pisa por aquí, entre los surcos. Si apartas esas hojas grandes, verás lo que se esconde debajo.',
    topics: [
      [
        '¿Qué crece ahí?',
        '¡Calabazas! Sus hojas cubren la tierra y le dan sombra. Y mira más arriba, el frijol se enreda en los tallos del maíz. Los sembramos juntos.',
      ],
      [
        '¿Cómo llego al río?',
        'Busca el cofre entre los pilares. Rodéalo y sigue por detrás del muro. Verás el puente y, con suerte, una guacamaya en uno de los postes.',
      ],
    ],
  },
  alfarera: {
    hello:
      'Esta jarra aún está húmeda. La dejé aquí a la sombra para que se seque despacio. ¿Me acompañas un rato?',
    topics: [
      [
        '¿Cómo le das forma?',
        'Hago tiras largas de barro y las pongo en espiral, una vuelta sobre otra. Luego aliso las uniones con una piedra hasta que desaparecen.',
      ],
      [
        '¿Adónde van las jarras?',
        'Al otro lado del río. Cuando estén listas, las llevaré en canoa. Tú puedes ir por el puente y buscar al canoero junto a las casas.',
      ],
    ],
  },
  canoero: {
    hello:
      'Hoy llevo maíz de vuelta río arriba. Al amanecer vi dos alas rojas rozando el agua. ¿También las viste?',
    topics: [
      [
        '¿Eran guacamayas?',
        'Sí. Fíjate en las plumas amarillas y azules cuando abran las alas. Si te quedas a unos pasos del puente, verás cómo vuelven a posarse.',
      ],
      [
        'Busco los templos',
        'Sigue la flecha de «Cofre raro». Si el agua te corta el paso, camina por la orilla hasta encontrar un puente. Busca el brillo violeta al pie del templo.',
      ],
    ],
  },
  tejedor: {
    hello:
      'Estoy terminando una manta. Me queda hilo para una última franja. ¿Qué color pondrías junto al rojo?',
    topics: [
      [
        'El verde del río',
        'Como el agua entre los juncos. Voy a separar las hebras y pasar el hilo verde de lado a lado. ¿Ves cómo cambia el dibujo?',
      ],
      [
        'El amarillo de las mazorcas',
        'Una franja de sol para llevar al hombro. Cuando vaya a La Milpa, les contaré de dónde saqué la idea.',
      ],
    ],
  },
}
type Props = {
  host: Host
  book: Journal
  seed: number
  busy: boolean
  warning: string
  submit: (role: Role, step: 'accept' | 'deliver') => Promise<boolean>
  close: () => void
}
export function Conversation({ host, book, seed, busy, warning, submit, close }: Props) {
  const [answer, say] = useState('')
  const [offer, showOffer] = useState(false)
  const [received, setReceived] = useState<Role | null>(null)
  const { role } = host
  const voice = voices[role]
  const quest = quests[role]
  const active = book[role]
  const returns = roles.filter((key) => {
    const m = book[key]
    return m && ready(key, m) && sameHost(host, recipient(seed, key, m))
  })
  async function deliver(key: Role) {
    if (await submit(key, 'deliver')) {
      setReceived(key)
      say(quests[key].thanks)
    }
  }
  return (
    <div className="kuk-veil kuk-chat">
      <section className="kuk-panel" role="dialog" aria-modal="true" aria-label={names[role]}>
        <small>{home(role)}</small>
        <h2>{names[role]}</h2>
        {offer && !active ? (
          <>
            <small className="kq-reward">
              {quest.title} · +{quest.xp} XP
            </small>
            <p>{quest.offer}</p>
            <button
              className="kuk-primary"
              disabled={busy}
              autoFocus
              onClick={() => void submit(role, 'accept')}
            >
              Aceptar misión
            </button>
            <button onClick={() => showOffer(false)}>Ahora no</button>
          </>
        ) : (
          <>
            {received && (
              <small className="kq-reward" role="status">
                Misión completada · +{quests[received].xp} XP
              </small>
            )}
            <p aria-live="polite">{answer || voice.hello}</p>
            {returns.map((key) => (
              <button className="kuk-primary" key={key} disabled={busy} onClick={() => void deliver(key)}>
                Entregar {quests[key].cargo} · +{quests[key].xp} XP
              </button>
            ))}
            {!active ? (
              <button className="kq-offer" onClick={() => showOffer(true)}>
                <span>Misión · {quest.title}</span> <b>+{quest.xp} XP</b>
              </button>
            ) : (
              !returns.includes(role) &&
              received !== role && (
                <div className="kq-note">
                  {quest.title} · {instruction(role, active)}
                </div>
              )
            )}
            {voice.topics.map(([topic, line], i) => (
              <button
                key={topic}
                autoFocus={i === 0}
                aria-pressed={line === answer}
                onClick={() => say(line)}
              >
                {topic}
              </button>
            ))}
            <button className={returns.length ? '' : 'kuk-primary'} onClick={close}>
              Hasta luego
            </button>
          </>
        )}
        {warning && <p role="alert">{warning}</p>}
      </section>
    </div>
  )
}

export function QuestLog({
  book,
  follow,
  tracked,
}: {
  book: Journal
  follow: (key: Role | null) => void
  tracked: Role | null
}) {
  return (
    <>
      <h2>Misiones de la selva</h2>
      <p>
        Habla con los aldeanos para aceptar sus encargos. Cada recompensa se suma a tus XP de la selva una
        sola vez.
      </p>
      {roles.map((role) => {
        const m = book[role]
        return (
          <div key={role} className="kq-entry">
            <small>
              {names[role]} · {home(role)}
            </small>
            <div>
              <b>{quests[role].title}</b>
              <span>+{quests[role].xp} XP</span>
            </div>
            {m && !m.done ? (
              <button onClick={() => follow(role)}>
                {tracked === role ? 'Siguiendo' : 'Seguir'} · {instruction(role, m)}
              </button>
            ) : (
              <span>{m ? '✓ Completada' : 'Por aceptar'}</span>
            )}
          </div>
        )
      })}
      {tracked && <button onClick={() => follow(null)}>Dejar de seguir misión</button>}
    </>
  )
}
