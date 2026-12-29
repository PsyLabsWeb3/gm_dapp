import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { legacy, channelName, transaction } from '../../game/farm/store'
import { apply, RuleError, type Action } from '../../game/farm/model'

export function useWorld(address: string | undefined) {
  const [world, setWorld] = useState(legacy)
  const [warning, warn] = useState('')
  const [busy, pending] = useState(false)
  const [offline, setOffline] = useState(false)
  const active = useRef(address?.toLowerCase() || '')
  const current = useRef(world)
  const channel = useRef<BroadcastChannel | null>(null)
  const owner = address?.toLowerCase() || ''
  useLayoutEffect(() => {
    active.current = owner
  }, [owner])
  const dispatch = useCallback(async (action?: Action) => {
    const before = active.current
    if (action) {
      pending(true)
      warn('')
    }
    try {
      const next = await transaction(() => active.current, action)
      if (next.version >= current.current.version) {
        current.current = next
        setWorld(next)
      }
      if (action) channel.current?.postMessage(next.version)
      setOffline(false)
      return action?.type === 'quest' || before === active.current
    } catch (error) {
      if (error instanceof RuleError) warn(error.message)
      else {
        setOffline(true)
        if (action?.type === 'quest' || (action?.type === 'chest' && !current.current.ledger[action.id])) {
          try {
            const next = apply({ ...current.current }, before, action, Date.now())
            current.current = next
            setWorld(next)
            return true
          } catch {
            warn('Acción no disponible. Revisa tu avance.')
            return false
          }
        }
        warn('No se pudo guardar la partida local. Revisa el almacenamiento del navegador.')
      }
      return false
    } finally {
      if (action) pending(false)
    }
  }, [])
  useEffect(() => {
    const sync = () => {
      void dispatch()
    }
    sync()
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel(channelName)
      channel.current.onmessage = sync
    }
    window.addEventListener('focus', sync)
    return () => {
      channel.current?.close()
      channel.current = null
      window.removeEventListener('focus', sync)
    }
  }, [dispatch])
  return { world, owner, dispatch, active, current, busy, warning, warn, offline }
}
