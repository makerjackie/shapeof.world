import * as T from 'three'
import { BODIES, MOON_IDS, ORBITS, PLANET_IDS } from './bodies'
import { elementsAt, longSpan } from './elements'
import type { Live, Slots, View } from './layout'
import { dayAt, placeOf, spanFor } from './model'
import { orbitalPeriodDays, orbitPathPoints } from './orbital-model'
import { MAX_GUESS, SIGNAL_TIME } from './signal'
import { ribbon } from './ribbon'
import { hasMoons, moonPoint, ORBIT_SECONDS, revolution, TRACKS } from './satellites'

const p = new T.Vector3()
const SEGMENTS = 240, TAIL = 28
// Make room past both ends for the glow, even at the slider limit.
const margin = .12, span = MAX_GUESS + 2 * margin
const along = (seconds: number) => (seconds + margin) / span

/** Centre lines stay at the real scale. The short fading arc records the direction of travel. */
export function makePaths() {
  const group = new T.Group()
  const pulse = ribbon(2, new T.Color('#67ddff'), 'light')
  const ruler = ribbon(2, new T.Color('#67ddff'), 'measure')
  ruler.uniforms.origin.value = along(0)
  ruler.uniforms.arrival.value = along(SIGNAL_TIME)
  group.add(pulse.mesh, ruler.mesh)
  const lines = [...PLANET_IDS, ...MOON_IDS].map(id => {
    const colour = new T.Color(id === 'earth' ? '#57baff' : BODIES[id].tone).lerp(new T.Color('#cfe1fb'), .41)
    const line = ribbon(SEGMENTS, colour, 'orbit'), arc = ribbon(TAIL, colour, 'tail')
    group.add(line.mesh, arc.mesh)
    return { id, arc, line }
  })
  let key = '', last = -1
  function update(view: View, live: Live, world: Slots, alpha: number, width: number, height: number, pixelRatio: number) {
    const measuring = view.mode === 'real' && view.step === 'signal'
    group.visible = alpha > .01 && (measuring || view.mode === 'time' || (view.mode === 'visit' && view.orbit))
    if (!group.visible) return
    ruler.mesh.visible = measuring
    if (measuring) {
      pulse.mesh.visible = false
      for (const { line, arc } of lines) line.mesh.visible = arc.mesh.visible = false
      // Origin at Earth's centre. Never infer distance from a scaled surface.
      p.copy(world.moon.p).multiplyScalar(-margin / SIGNAL_TIME).toArray(ruler.source, 0)
      p.copy(world.moon.p).multiplyScalar((MAX_GUESS + margin) / SIGNAL_TIME).toArray(ruler.source, 3)
      ruler.commit(); ruler.set(width, height, alpha)
      ruler.uniforms.ratio.value = pixelRatio
      ruler.uniforms.pulse.value = along(live.signal.progress * SIGNAL_TIME)
      ruler.uniforms.estimate.value = along(live.signal.estimate)
      return
    }
    const planet = view.mode === 'time', long = planet && longSpan(live.today, spanFor(view.centre))
    const time = planet ? dayAt(view.centre, live.today, live.at) : view.mode === 'visit' && hasMoons(view.body) ? live.orbit * revolution(view.body) : 0
    const stamp = planet ? view.centre + Math.floor(time / 3652.5) + Number(long) * 1e4 : view.mode === 'visit' ? view.body : ''
    pulse.mesh.visible = stamp === 'earth'
    if (pulse.mesh.visible) {
      // One real-time flash per 1.28 s. It follows the instantaneous centre line, even when scrubbed backwards.
      world.moon.p.toArray(pulse.source, 3)
      pulse.commit(); pulse.set(width, height, alpha)
      pulse.uniforms.pulse.value = (live.orbit * ORBIT_SECONDS / SIGNAL_TIME) % 1
    }
    for (const { id, arc, line } of lines) {
      const host = BODIES[id].parent
      line.mesh.visible = arc.mesh.visible = !!host !== planet && world[id].on
      if (!line.mesh.visible) continue
      line.set(width, height, alpha * (planet ? id === view.centre ? .67 : .32 : .425))
      arc.set(width, height, alpha)
      if (stamp !== key) {
        if (id in TRACKS) {
          const moon = id as keyof typeof TRACKS
          for (let i = 0; i < SEGMENTS; i++) {
            moonPoint(p, moon, i * TRACKS[moon].days / SEGMENTS).toArray(line.source, i * 3)
          }
        } else {
          const orbit = orbitPathPoints(elementsAt(id as keyof typeof ORBITS, time, long), SEGMENTS)
          for (let i = 0; i < orbit.length; i++) line.source[i] = orbit[i] * 10
        }
        line.commit()
      }
      if (time === last && stamp === key) continue
      for (let j = 0; j < TAIL; j++) {
        if (id in TRACKS) {
          const moon = id as keyof typeof TRACKS
          moonPoint(p, moon, time - TRACKS[moon].days * j / TAIL * .29)
        } else {
          const body = id as keyof typeof ORBITS
          p.set(...placeOf(body, time - orbitalPeriodDays(ORBITS[body]) * j / TAIL * .17, long)).multiplyScalar(10)
        }
        p.toArray(arc.source, j * 3)
      }
      arc.commit()
    }
    last = time; key = stamp
  }
  return { group, update, dispose() {
    ruler.dispose(); pulse.dispose()
    lines.forEach(({ line, arc }) => { line.dispose(); arc.dispose() })
  } }
}
