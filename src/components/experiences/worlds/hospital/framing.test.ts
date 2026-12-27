import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { createRig } from './framing'
import { enter } from './model'
import { movement } from './routes'

describe('camera handoff', () => {
  it.each([-1, 1])('takes the same path into registration after orbiting %d turn', (turns) => {
    const rig = createRig()
    const reference = createRig()
    const wide = enter('hospital'), close = enter('identity')
    const box = new Vector3()
    const sample = (r: typeof rig, state: typeof close, manual: boolean) => {
      r.update(state, 0, 1 / 60, [1366, 768, 0], false, false, movement(state.step, 0), box, manual)
      return r.camera.getWorldDirection(new Vector3())
    }
    sample(reference, wide, true)
    for (let i = 0; i <= 32; i++) {
      wide.camera.yaw = turns * Math.PI * 2 * i / 32
      sample(rig, wide, true)
    }
    for (let i = 0; i < 90; i++) {
      const actual = sample(rig, close, false)
      expect(actual.distanceTo(sample(reference, close, false))).toBeLessThan(1e-6)
    }
  })
})
