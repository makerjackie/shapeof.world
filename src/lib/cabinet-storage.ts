import { cabinetKey, localDay, preview, unpack, type Collection, type Keepsake } from './cabinet'
import { safeLocalStorage, type SafeStorage } from './storage'

export function inspectShelf(onChange: (items: Collection) => void) {
  if (import.meta.env.DEV) {
    const sample = preview(new URLSearchParams(window.location.search).get('fill'), localDay(new Date()))
    if (sample) {
      onChange(sample)
      return () => {}
    }
  }
  const sync = (e?: StorageEvent) => {
    if (!e || e.key === null || e.key === cabinetKey) onChange(unpack(safeLocalStorage.get(cabinetKey)))
  }
  sync()
  window.addEventListener('storage', sync)
  return () => window.removeEventListener('storage', sync)
}

// Like Atlas, read again *inside* the device lock before changing the entry.
// The caller can show the object only if this tab really did save it first.
export async function keep(
  item: Keepsake,
  storage: SafeStorage = safeLocalStorage,
  locks: Pick<LockManager, 'request'> | undefined = globalThis.navigator?.locks,
) {
  try {
    if (!locks) return false
    return await locks.request(cabinetKey, { mode: 'exclusive' }, () => {
      const items = unpack(storage.get(cabinetKey))
      if (items[item.id]) return false
      items[item.id] = item
      return storage.set(cabinetKey, JSON.stringify(items))
    })
  } catch {
    return false
  }
}
