import { useEffect, useRef, useState } from 'react'
import { bottles, type Bottle } from '../../game/progress'
import { bottleView } from './bottleView'
import './collection.css'

const ids = Object.keys(bottles) as Bottle[]
// Data printed on the labels of the supplied models.
const blend = { type: 'Ensamble joven', maguey: 'Espadín y Tepeztate', volume: 700, alcohol: 42 }
const classic = { type: 'Joven', maguey: '100 % Espadín', volume: 750, alcohol: 40 }
const labels = {
  joven: { ...classic, design: 'Vidrio claro, etiqueta blanca y sello verde oliva sobre corcho natural.' },
  colibri: { ...blend, design: 'Un colibrí de alas rosas entre flores y hojas sobre un fondo carmín.' },
  lagartija: {
    ...blend,
    design: 'Un conejo anaranjado entre flores, cactus y hojas de distintos tonos de verde.',
  },
  reposado: {
    ...classic,
    type: 'Reposado',
    volume: 700,
    design: 'Tonos ámbar, etiqueta color arena y un sello negro sobre el corcho.',
  },
  pintada: {
    ...blend,
    design: 'Sobre el fondo turquesa, puntos dorados y verdes dibujan motivos vegetales.',
  },
  espadin: {
    ...blend,
    type: 'Ensamble',
    design: 'Etiqueta violeta con letras doradas y un sello a juego en el cuello.',
  },
  violeta: {
    ...blend,
    design: 'El rosa y el naranja contrastan con el fondo violeta entre flores y cactus.',
  },
} satisfies Record<Bottle, typeof blend & { design: string }>

const paths = {
  close: 'M6 6l12 12M6 18L18 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  inspect: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10h6M10 7v6',
  open: 'M6 18 18 6M6 6h12v12',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  reset: 'M3 5v6h6M3 11a9 9 0 1 1 2 7',
}
function icon(name: keyof typeof paths) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function BottleStudio({ id }: { id: Bottle }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof bottleView> | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const start = requestAnimationFrame(() => {
      try {
        view.current = bottleView(
          canvas.current!,
          id,
          () => setStatus('ready'),
          () => setStatus('error'),
        )
      } catch {
        setStatus('error')
      }
    })
    return () => {
      cancelAnimationFrame(start)
      view.current?.dispose()
      view.current = null
    }
  }, [id, attempt])
  return (
    <div className="kuk-studio">
      <div className="kuk-view">
        <canvas
          key={attempt}
          ref={canvas}
          tabIndex={0}
          aria-label={bottles[id] + ' en 3D. Usa las flechas para girar y desplazar la botella.'}
          onKeyDown={(e) => {
            const actions: Record<string, () => void> = {
              ArrowLeft: () => view.current?.move(-0.25, 0),
              ArrowRight: () => view.current?.move(0.25, 0),
              ArrowUp: () => view.current?.move(0, 0.1),
              ArrowDown: () => view.current?.move(0, -0.1),
            }
            if (actions[e.key]) {
              e.preventDefault()
              actions[e.key]()
            }
          }}
        />
        {status === 'loading' && <span role="status">Cargando botella…</span>}
        {status === 'error' && (
          <div role="alert">
            <p>No se pudo cargar el modelo 3D.</p>
            <button
              onClick={() => {
                setStatus('loading')
                setAttempt(attempt + 1)
              }}
            >
              Reintentar
            </button>
          </div>
        )}
      </div>
      <div className="kuk-zoom">
        <button aria-label="Alejar" onClick={() => view.current?.zoom(1 / 1.5)}>
          {icon('minus')}
        </button>
        <button aria-label="Restablecer vista" onClick={() => view.current?.reset()}>
          {icon('reset')}
        </button>
        <button aria-label="Acercar" onClick={() => view.current?.zoom(1.5)}>
          {icon('plus')}
        </button>
      </div>
      <p>Arrastra para girar</p>
    </div>
  )
}
function BottleInspector({ id }: { id: Bottle }) {
  const label = labels[id]
  return (
    <div className="kuk-detail">
      <BottleStudio id={id} />
      <div className="kuk-specs">
        <small>Guerrero Maya</small>
        <h2 id="collection-title">{bottles[id]}</h2>
        <p>{label.design}</p>
        <dl>
          <div>
            <dt>Mezcal</dt>
            <dd>{label.type}</dd>
          </div>
          <div>
            <dt>Maguey</dt>
            <dd>{label.maguey}</dd>
          </div>
          <div>
            <dt>Contenido</dt>
            <dd>{label.volume} ml</dd>
          </div>
          <div>
            <dt>Alcohol</dt>
            <dd>{label.alcohol} % vol.</dd>
          </div>
        </dl>
        <a
          className="kuk-primary"
          href="https://mezcal-gm-3-d-site.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Comprar botella {icon('open')}
        </a>
      </div>
    </div>
  )
}

export function BottleCollection({ found, onResume }: { found: Bottle[]; onResume: () => void }) {
  const [selected, select] = useState<Bottle | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const last = useRef<Bottle | null>(null)
  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    return () => modal.close()
  }, [])
  useEffect(() => {
    const modal = dialog.current!
    modal.scrollTop = 0
    if (selected) modal.querySelector<HTMLButtonElement>('.kuk-back')?.focus()
    else if (last.current) modal.querySelector<HTMLButtonElement>('[data-id="' + last.current + '"]')?.focus()
    last.current = selected
  }, [selected])
  return (
    <dialog
      ref={dialog}
      className="kuk-panel kuk-collection"
      aria-labelledby="collection-title"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        if (selected) select(null)
        else onResume()
      }}
    >
      {selected && (
        <button className="kuk-back" onClick={() => select(null)}>
          {icon('back')} Colección
        </button>
      )}
      <button className="kuk-close" aria-label="Cerrar" onClick={onResume}>
        {icon('close')}
      </button>
      {selected ? (
        <BottleInspector id={selected} />
      ) : (
        <>
          <small>Guerrero Maya</small>
          <h2 id="collection-title">
            Colección{' '}
            <span>
              {found.length} / {ids.length}
            </span>
          </h2>
          <p>
            {found.length === ids.length
              ? 'Colección completa'
              : 'Busca el brillo verde en los rincones del templo.'}
          </p>
          <ul>
            {ids.map((id) => {
              const available = found.includes(id)
              return (
                <li key={id}>
                  <button
                    disabled={!available}
                    data-id={id}
                    onClick={() => select(id)}
                    aria-label={(available ? 'Inspeccionar ' : 'Por encontrar · ') + bottles[id]}
                  >
                    {available && <img src={'/game/kukulcan/detail/' + id + '.webp'} alt="" />}
                    <span>{bottles[id]}</span>
                    {icon(available ? 'inspect' : 'lock')}
                  </button>
                </li>
              )
            })}
          </ul>
          <button className="kuk-primary" onClick={onResume}>
            Seguir explorando
          </button>
        </>
      )}
    </dialog>
  )
}
