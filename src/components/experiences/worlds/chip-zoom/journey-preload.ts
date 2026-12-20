import layoutUrl from './data/alu-layout.json.gz?url'
import type { Layout } from './model'

/** The journey's layout (1.2 MB) is fetched once per page, on intent (hover, focus, touch) or on
 * entry, never with the opening; the decoder stays out of the opening's code. */
let layout: Promise<Layout> | null = null
export function loadJourneyLayout(): Promise<Layout> {
  if (!layout) {
    layout = fetch(layoutUrl)
      .then((response) => { if (!response.ok) throw new Error(`Layout HTTP ${response.status}`); return response.arrayBuffer() })
      .then(async (buffer) => (await import('./load-layout')).decodeLayout(buffer))
    layout.catch(() => { layout = null })
  }
  return layout
}
/** Back on the opening for a while: let the parsed layout go (and with it every mask geometry
 * cached on its polygon arrays). Coming back fetches it from the HTTP cache and parses it again. */
export function releaseJourneyLayout() {
  layout = null
}

let journeyModule: Promise<unknown> | null = null
/** Warm the journey's code and data before the click. */
export function preloadJourney() {
  journeyModule ??= import('./JourneyAct').catch(() => { journeyModule = null })
  loadJourneyLayout().catch(() => undefined)
}
