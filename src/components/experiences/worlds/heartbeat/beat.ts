import * as T from 'three'
import { PINS, type PinId } from './content'

/** One heart, one beat, one cut: shared by everything that is drawn. */
export const beat = {
  squeeze: { value: 0 }, kick: { value: 0 }, inlet: { value: 1 }, outlet: { value: 0 },
  /** Points with dot(p, xyz) > w are cut away. */
  cut: { value: new T.Vector4(0, 0, 1, 96) },
  /** How full of blood the rooms are drawn, and seconds for the ripples on it. */
  blood: { value: 0 }, time: { value: 0 }, tour: { value: 0 },
  /** Milliseconds since the sinus node fired, and how strongly the wave shows. */
  now: { value: 0 }, wave: { value: 0 }, back: { value: 300 },
}

/** Put lights and labels on the same moving landmark. */
export function positionPin(point: T.Vector3, id: PinId) {
  const { at, shift, kick } = PINS[id]
  const s = beat.squeeze.value, k = beat.kick.value
  return point.set(
    at[0] + s * shift[0] + k * (kick?.[0] ?? 0),
    at[1] + s * shift[1] + k * (kick?.[1] ?? 0),
    at[2] + s * shift[2] + k * (kick?.[2] ?? 0),
  )
}
