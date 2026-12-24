/** What every mode of this world gives to the theatre, which keeps the time, the eye and the page. */
import type * as T from 'three'
import type { Fill, Stage } from './stage'
import type { View } from './view'
import type { Live } from './theatre'

export type Page = { wide: number; tall: number; narrow: boolean; /** Free of words and bars. */ free: { left: number; right: number; top: number; bottom: number }; /** No words on the page: someone is taking a picture of it. */ bare: boolean; light: boolean; /** Seconds to wait between two paintings of the network, so that slow devices keep up. */ pace: number }
export interface Act {
  readonly scene: T.Scene
  readonly room: Fill
  /** False while something is still being fetched. */
  ready: boolean
  enter(live: Live, page: Page): void
  leave(): void
  /** Moves everything on. Returns true while anything on the picture changes. */
  step(delta: number, live: Live, page: Page, stage: Stage): boolean
  view(live: Live, page: Page): View
  /** The hand on the picture; returns true if the act took the touch, otherwise it turns the view. */
  press?(ray: T.Ray, live: Live): boolean
  drag?(ray: T.Ray, live: Live): void
  lift?(ray: T.Ray, live: Live, moved: number): void
  cursor?(ray: T.Ray, live: Live): string | null
  dispose(): void
}
