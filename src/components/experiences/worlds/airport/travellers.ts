import * as T from 'three'
import { group, pi } from './craft'
import { baggageHandler, createPerson } from './people'
import { gateWalk, type Place } from './concourse'
import { isLab, type Shot, type Plan } from './model'

/** People are part of the distance here. The queue on the bridge and the crews
 * under the wings show who is waiting. Nobody stands in front of the lens. */
export function travellers(scene: T.Scene) {
  const visitors = group(scene)
  const stream = Array.from({ length: 13 }, (_, i) => createPerson('pax', i))
  const staff = Array.from({ length: 7 }, (_, i) => createPerson('crew', i === 0 ? 0 : (i - 1) % 4 + 1))
  visitors.add(...[...stream, ...staff].map(v => v.root))
  const move = (person: typeof stream[number], p: Place, time: number, walk: number, gesture = 0) => {
    person.root.position.set(p.x, p.y + .011, p.z)
    person.root.rotation.y = p.yaw
    person.update(time, walk, gesture)
  }
  return (shot: Shot, minute: number, plan: Plan, time: number) => {
    visitors.visible = shot !== 'sort' && shot !== 'climb' && minute < plan.push + .4
    if (!visitors.visible) return
    const lab = isLab(shot), near = shot === 'load'
    const exits = minute > 2 && minute < plan.deplane
    const enters = minute >= plan.boarding && minute < plan.seated
    for (const [i, person] of stream.entries()) {
      const f = (time * .034 + (i + 1) / (stream.length + 1)) % 1
      person.root.visible = lab && (exits || enters) && f <= .98
      if (!person.root.visible) continue
      const pose = gateWalk(exits ? 1 - f : f)
      if (exits) pose.yaw += pi
      move(person, pose, (exits ? -1 : 1) * pose.distance / 1.4, 1)
    }
    const handler = (idx: number, x: number, z: number, yaw: number, show: boolean, motion = 0, gesture = 0) => {
      const person = staff[idx]
      person.root.visible = show
      if (show) move(person, { x, y: .051, z, yaw }, time, motion, gesture)
    }
    const phase = Math.sin(time * .78), step = Math.cos(time * .55)
    handler(0, 20.68, -3.1, -pi + .17, shot === 'push', 0, .16)
    const porter = staff[1]
    porter.root.visible = !near && minute > 1 && minute < plan.bags
    if (porter.root.visible) {
      const q = (minute - plan.bags + 4) / .75
      const h = baggageHandler(q)
      porter.root.position.set(h.x, h.y, h.z)
      porter.root.rotation.y = h.yaw
      porter.update(time, 0, 0, q)
    }
    handler(2, 9.13, 9.04 + .32 * phase, .88, !near && minute > .52 && minute < plan.bags, 0)
    handler(3, -7.68, 8.8, pi, minute > 2 && minute < plan.catering)
    handler(4, -5 + 1.6 * phase, 8.75, Math.cos(time * .78) < 0 ? pi : 0, minute > 10 + plan.heldFuel && minute < plan.fuel, Math.abs(Math.cos(time * .78)) * .86)
    handler(5, -10.25, -5.6 + 1.9 * step, Math.sin(time * .55) > 0 ? pi / 2 : -pi / 2, minute > 2 && minute < plan.closed, .72 * Math.abs(Math.sin(time * .55)))
    handler(6, 18.5, 3.6, pi, !near && minute > 1 && minute < plan.closed, 0)
  }
}
