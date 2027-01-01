import {
  cabinetKey,
  localDay,
  pieces,
  preview,
  unpack,
  type Collection,
  type Keepsake,
  type Piece,
  type Slide,
} from './cabinet'
import { safeLocalStorage, safeSessionStorage, type SafeStorage } from './storage'

const changed = 'sow:cabinet-change'

export function inspectShelf(onChange: (items: Collection) => void) {
  if (import.meta.env.DEV) {
    const sample = preview(new URLSearchParams(window.location.search).get('fill'), localDay(new Date()))
    if (sample) {
      onChange(sample)
      return () => {}
    }
  }
  const sync = () => onChange(unpack(safeLocalStorage.get(cabinetKey)))
  const otherTab = (e: StorageEvent) => {
    if (e.key === null || e.key === cabinetKey) sync()
  }
  sync()
  window.addEventListener('storage', otherTab)
  window.addEventListener(changed, sync)
  return () => {
    window.removeEventListener('storage', otherTab)
    window.removeEventListener(changed, sync)
  }
}

type Locks = Pick<LockManager, 'request'> | undefined
// Like Atlas, read again *inside* the device lock before changing the entry.
async function update(edit: (items: Collection) => 'place' | 'offer' | 'skip', storage: SafeStorage, locks: Locks) {
  try {
    if (!locks) return false
    return await locks.request(cabinetKey, { mode: 'exclusive' }, () => {
      const items = unpack(storage.get(cabinetKey))
      const change = edit(items)
      if (change === 'skip' || !storage.set(cabinetKey, JSON.stringify(items))) return false
      if (storage === safeLocalStorage) window.dispatchEvent(new Event(changed))
      return change === 'place'
    })
  } catch {
    return false
  }
}

/** Only the tab that saved an object's first placement may play the flight.
 * Keep at most one alternative sky. It never displaces the slide on view. */
export function keep(
  item: Keepsake,
  storage: SafeStorage = safeLocalStorage,
  locks: Locks = globalThis.navigator?.locks,
) {
  return update(
    items => {
      const prior = items[item.id]
      if (!prior) {
        items[item.id] = item
        return 'place'
      }
      if (
        item.id === 'snowflake' &&
        prior.id === 'snowflake' &&
        prior.sky !== item.sky &&
        items.nextSnowflake?.sky !== item.sky
      ) {
        items.nextSnowflake = item
        return 'offer'
      }
      return 'skip'
    },
    storage,
    locks,
  )
}

/** A stale prompt in another tab must never approve a different crystal. */
export function chooseSlide(offer: Slide, accept: boolean) {
  return update(
    items => {
      const next = items.nextSnowflake
      if (!next || next.sky !== offer.sky || next.day !== offer.day) return 'skip'
      if (accept) items.snowflake = next
      delete items.nextSnowflake
      return 'place'
    },
    safeLocalStorage,
    globalThis.navigator?.locks,
  )
}

// A one-way, tab-local handoff. Following a URL or reloading it cannot
// replay a delivery, and no part of the collection is added to the URL.
const handoff = 'sow.cabinet.arriving'
export function sendToShelf(id: Piece) {
  safeSessionStorage.set(handoff, JSON.stringify({ id, time: Date.now() }))
}
export function receiveAtShelf(): Piece | undefined {
  const raw = safeSessionStorage.get(handoff)
  if (!raw) return
  safeSessionStorage.remove(handoff)
  try {
    const { id, time } = JSON.parse(raw)
    if (typeof time === 'number' && time <= Date.now() && Date.now() - time < 30000 && pieces.includes(id)) return id
  } catch {
    // The shelf can still open without an animation.
  }
}
