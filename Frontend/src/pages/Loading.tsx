import { Component, type ReactNode } from 'react'
import './loading.css'

// The first thing seen: it stands while the code of the city, and then the city itself, arrive.
export function Loading({ done = false }: { done?: boolean }) {
  return (
    <div className={'gm-loading' + (done ? ' gm-loading-done' : '')} role="status" aria-label="Loading" aria-hidden={done}>
      <img src="/game/home/logo.png" alt="" width="150" height="150" />
      <span className="gm-loading-band" />
    </div>
  )
}

// What stands in place of the world when it cannot open.
export function Unavailable({ children }: { children?: ReactNode }) {
  return (
    <div className="gm-loading gm-unavailable" role="alert">
      <img src="/game/home/logo.png" alt="" width="150" height="150" />
      <p>The world could not open.</p>
      <button type="button" onClick={() => window.location.reload()}>Try again</button>
      {children}
    </div>
  )
}

// The code of the city can fail to arrive, for one right after a new version is published.
export class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <Unavailable /> : this.props.children
  }
}
