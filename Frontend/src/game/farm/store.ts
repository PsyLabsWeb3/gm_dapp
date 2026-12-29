import { ledgerKey, restoreLedger } from '../progress/journey.ts'
import { apply, RuleError, initial, type Action, type World } from './model.ts'

const key = 'gm:kukulcan:finca:v1'
let database: Promise<IDBDatabase> | undefined
function open() {
  if (!database)
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(key, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('demo')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => resolve(request.result)
    })
  return database
}
export function legacy() {
  try {
    return initial(restoreLedger(localStorage.getItem(ledgerKey)))
  } catch {
    return initial({})
  }
}
// Serialize even the initial import. An aborted transaction can never leave a paid but missing farm.
export async function transaction(address: () => string, action?: Action) {
  const owner = address()
  const db = await open()
  return new Promise<World>((resolve, reject) => {
    const tx = db.transaction('demo', 'readwrite')
    const store = tx.objectStore('demo')
    const read = store.get('world')
    let next: World
    let reason: unknown
    function guard() {
      if (action && action.type !== 'chest' && action.type !== 'quest' && address() !== owner)
        throw new RuleError('La wallet cambió.')
    }
    read.onsuccess = () => {
      try {
        guard()
        next = read.result ?? legacy()
        if (action) apply(next, owner, action, Date.now())
        if (action || !read.result) {
          const write = store.put(next, 'world')
          write.onsuccess = () => {
            try {
              guard()
            } catch (e) {
              reason = e
              tx.abort()
            }
          }
        }
      } catch (e) {
        reason = e
        tx.abort()
      }
    }
    tx.onabort = () => reject(reason ?? tx.error)
    tx.oncomplete = () => resolve(next)
  })
}
export const channelName = key
