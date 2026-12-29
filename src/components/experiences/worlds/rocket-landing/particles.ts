import * as T from 'three'

export type EmitterState = {
  /** Strength 0..1 of the jet hitting the deck. */
  impinge: number
  /** Where the jet axis meets the deck, ship frame. */
  center: T.Vector3
  /** Engine lit. */
  firing: boolean
  /** Seconds since the engine stopped at touchdown (0 while it runs). */
  cutoff: number
  /** Reach of the deck fire, m. */
  reach: number
}

export function newEmitterState(): EmitterState {
  return { impinge: 0, center: new T.Vector3(), firing: false, cutoff: 0, reach: 3 }
}
