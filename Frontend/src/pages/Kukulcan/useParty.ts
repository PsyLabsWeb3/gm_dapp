import { useEffect, useState } from 'react'
import type { createGame } from '../../game/scene'
import { createPresence, type Status } from '../../game/network/presence'

export const photonId = import.meta.env.VITE_PHOTON_APP_ID?.trim()
const region = import.meta.env.VITE_PHOTON_REGION?.trim().toLowerCase() || 'us'

export const connectionText: Record<Status, string> = {
  solo: 'Individual',
  connecting: 'Conectando…',
  online: 'En línea',
  retrying: 'Reconectando…',
  full: 'Sala llena',
  unavailable: 'Sin conexión',
}

export function useParty(game: React.RefObject<ReturnType<typeof createGame> | null>, active: boolean) {
  const [party] = useState(createPresence)
  const [status, setStatus] = useState<Status>('solo')
  const [count, setCount] = useState(0)
  useEffect(
    () =>
      party.subscribe(() => {
        const state = party.read()
        setStatus(state.status)
        setCount(state.others.length + (state.me ? 1 : 0))
      }),
    [party],
  )
  useEffect(() => {
    if (!active || !photonId) return
    let stopped = false
    let leave: (() => void) | undefined
    party.publish('connecting')
    import('../../game/network/photon')
      .then(({ connectJungle }) => {
        if (!stopped) leave = connectJungle(photonId, region, () => game.current?.avatarPosition(), party)
      })
      .catch(() => {
        if (!stopped) party.publish('unavailable')
      })
    return () => {
      stopped = true
      leave?.()
      party.publish('solo')
    }
  }, [active, game, party])
  return { party, status, count }
}
