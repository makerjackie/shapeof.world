import { useSyncExternalStore } from 'react'
import { AccessibilityInfo, AppState } from 'react-native'
import { stage } from '../../modules/world-stage'
import { worlds } from '../generated/worlds'
import type { Locale, World } from './types'

/** Everything the app remembers. It stays on the device: there is no account and nothing is sent anywhere. */
export type Saved = {
  language: 'system' | Locale
  sound: boolean
  haptics: boolean
  /** null follows the system's own setting. */
  calm: boolean | null
  favourites: string[]
  /** Most recent first. */
  played: string[]
}

const KEY = 'saved.v3', KEPT = 12
const known = new Map(worlds.map((world) => [world.id, world]))
const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)
const ids = (value: unknown) => (Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [])

function load(): Saved {
  let raw: Record<string, unknown> | undefined
  try {
    const parsed: unknown = JSON.parse(stage.read(KEY) ?? 'null')
    if (parsed && typeof parsed === 'object') raw = parsed as Record<string, unknown>
  } catch { /* A damaged note is the same as none. */ }
  // The first start after the Flutter app: keep the choices that still mean the same.
  if (!raw) {
    const old = stage.previousApp()
    raw = { language: old.locale, sound: old.muted == null ? undefined : !old.muted, haptics: old.haptics }
  }
  return {
    language: raw.language === 'zh' || raw.language === 'en' ? raw.language : 'system',
    sound: flag(raw.sound, true),
    haptics: flag(raw.haptics, true),
    calm: typeof raw.calm === 'boolean' ? raw.calm : null,
    favourites: ids(raw.favourites),
    played: ids(raw.played).slice(0, KEPT),
  }
}

const systemLocale = (): Locale => (/^zh\b/iu.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'zh' : 'en')

/** What the phone itself is set to, next to what was chosen here. */
type State = Saved & { systemCalm: boolean; systemLocale: Locale }
let state: State = { ...load(), systemCalm: false, systemLocale: systemLocale() }
const listeners = new Set<() => void>()

function set(change: Partial<State>) {
  state = { ...state, ...change }
  const { systemCalm: _, systemLocale: __, ...saved } = state
  if (Object.keys(change).some((key) => !key.startsWith('system'))) stage.write(KEY, JSON.stringify(saved))
  for (const listener of listeners) listener()
}

void AccessibilityInfo.isReduceMotionEnabled().then((systemCalm) => { if (systemCalm) set({ systemCalm }) })
AccessibilityInfo.addEventListener('reduceMotionChanged', (systemCalm) => set({ systemCalm }))
// Android changes the language of a running app; it comes back from the system's settings speaking the new one.
AppState.addEventListener('change', (now) => {
  const locale = systemLocale()
  if (now === 'active' && locale !== state.systemLocale) set({ systemLocale: locale })
})
void stage.setHaptics(state.haptics)

export const saved = () => ({ ...state, locale: state.language === 'system' ? state.systemLocale : state.language, still: state.calm ?? state.systemCalm })

export const change = {
  language: (language: Saved['language']) => set({ language }),
  sound: (sound: boolean) => set({ sound }),
  haptics: (haptics: boolean) => { set({ haptics }); void stage.setHaptics(haptics) },
  calm: (calm: boolean) => set({ calm }),
  favourite: (id: string) => set({ favourites: state.favourites.includes(id) ? state.favourites.filter((other) => other !== id) : [id, ...state.favourites] }),
  played: (id: string) => set({ played: [id, ...state.played.filter((other) => other !== id)].slice(0, KEPT) }),
}

let view = saved(), from = state
function snapshot() {
  if (from !== state) { from = state; view = saved() }
  return view
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useSaved = () => useSyncExternalStore(subscribe, snapshot)

export const findWorld = (id: string): World | undefined => known.get(id)
/** Skips what this version of the app does not have, without forgetting it. */
export const present = (list: string[]) => list.flatMap((id) => known.get(id) ?? [])
