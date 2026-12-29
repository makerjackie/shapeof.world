import * as T from 'three'
import { Batch, group } from './craft'
import { TARGET, onStand, pushedBack, type Plan } from './model'

/** Half the plan view, nose to tail. Traced from our own jet. */
const HALF = [[18.8, 0], [17.4, 1.2], [14.2, 1.98], [5.7, 1.98], [-6.5, 17.7], [-8.6, 17.7], [-3.6, 6.3], [-2.4, 1.98],
  [-11.5, 1.86], [-14, 1.2], [-17.1, 6.1], [-18.5, 6.1], [-17.6, .7], [-18.8, 0]] as const

/** The jet that would have left on time, chalked on the ground. It goes at
 * 17:46 whatever the visitor does, so the gap to the real one is the delay. */
export function onTimeOutline(scene: T.Scene) {
  const root = group(scene), b = new Batch()
  for (const side of [-1, 1]) for (let i = 1; i < HALF.length; i++) {
    const [x1, z1] = HALF[i - 1], [x2, z2] = HALF[i]
    b.stripe(x1, z1 * side, x2, z2 * side, .3, '#fff4dc', 0, 'lit')
  }
  const [line] = b.finish(root, false, true)
  const ink = line.material as T.MeshBasicMaterial
  ink.transparent = true; ink.depthWrite = false; ink.polygonOffset = true; ink.polygonOffsetFactor = -3
  return (lab: boolean, minute: number, p: Plan) => {
    const gone = minute - TARGET
    root.visible = lab && gone > 0 && p.push > TARGET + .2
    if (!root.visible) return
    const s = pushedBack(onStand(minute, TARGET))
    root.position.set(s.x, .13, s.z); root.rotation.y = s.yaw
    ink.opacity = .82 * Math.min(1, gone * 2)
  }
}
