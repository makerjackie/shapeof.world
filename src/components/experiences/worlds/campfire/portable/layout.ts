import type { Log } from './grid'

/** Things around the fire, in the same metres as the pile. The camera starts on the −z side. */
export const NEW_LOG: Log = { a: [.42, .062, -.30], b: [-.11, .372, -.01], r: .05, burn: 1 }
/** Two logs to sit on. */
export const BENCHES: Log[] = [
  { a: [1.02, .118, -.34], b: [1.32, .124, .86], r: .125, burn: 0 },
  { a: [-1.16, .122, -.18], b: [-1.16, .116, 1.02], r: .13, burn: 0 },
]
/** A domed steel cover. It clears the pile and stands inside the ring of stones. */
export const LID = { r: .535, h: .455 }
