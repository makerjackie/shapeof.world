import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { createRig } from './framing'
import { enter } from './model'

describe('camera handoff', () => {
  it.each([-1, 1])('takes the same path into a room after orbiting %d turn', (turns) => {
    const rig = createRig(), reference = createRig(), box = new Vector3()
    const wide = enter('stack'), close = enter('ct')
    const sample = (r: typeof rig, state: typeof close, manual: boolean) => {
      r.update(state, 0, 1 / 60, [1366, 768, 0], false, false, box, manual)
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
