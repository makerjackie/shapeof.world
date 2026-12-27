import type { LabFrame, Point, Track } from '../frame'
import { ease, mix } from './field'
import type { Atom, Field, Marker } from './field'
import { sampleField } from './molecules'

export type Disc = Point & { atom: Atom; r: number }
export type Caption = Point & { marker: Marker; anchor: Disc; size: number; width: number }
export type View = ReturnType<typeof project>

/** All focal transforms use the same CSS-pixel centre as the macro camera. */
export function camera(frame: LabFrame) {
  const { zoom, radius, center } = frame.lens
  const { focus } = frame.active
  return {
    x: mix(focus.x, center.x, zoom),
    y: mix(focus.y, center.y, zoom),
    radius: Math.max(1, radius * mix(.12, 1, ease(.18, 1, zoom))),
  }
}

function caption(marker: Marker, anchor: Disc, scene: Field, cam: ReturnType<typeof camera>): Caption | null {
  const { x, y, radius: r } = cam
  const { track, formula } = marker
  const selected = track && scene.selected === track
  const small = r < 123
  const size = Math.min(selected ? 21 : 16, Math.max(selected ? 13 : 11, r * (selected ? .072 : .058)))
  const width = size * (.59 * formula.length + .32)
  const text = (u: number, v: number) => ({
    marker, anchor, size, width, x: x + r * u, y: y + r * v,
  })
  // Stable attachment rails rather than labels jumping to a new side as atoms move.
  switch (scene.cup.experiment) {
    case 'snow':
      if (track === 'Ca') return { ...text(0, 0), x: anchor.x, y: anchor.y, size: Math.min(size, Math.max(11, anchor.r * .67)) }
      if (track === 'CO3') return text(.624, .531)
      return track === 'Na' ? text(-.677, .674) : text(.664, -.737)
    case 'gas':
      if (track === 'C') {
        const rise = scene.cup.gas > 0 || scene.cup.escaped > 0 ? ease(.40, .95, scene.p) : 0
        return text(mix(r < 105 ? -.90 : -.765, -.515, rise), Math.max(-.73, (anchor.y - y) / r - .03 - .064 * rise))
      }
      if (track === 'Na') return text(-.524, .856)
      if (track === 'Cl') return text(.66, -.29)
      if (small) return null
      if (formula === 'H₂O') return scene.p > .5 ? text(.01, .70) : null
      return text(.49, .644)
    case 'ph':
      if (track === 'H') return text(-.36, -.57)
      if (track === 'OH') return text(.41, .56)
      if (track === 'Na') return text(-.68, .36)
      if (track === 'Cl') return text(.69, -.365)
      if (small && !selected) return null
      return formula === 'CH₃COOH' ? text(.24, -.77) : text(-.26, .77)
    case 'blank':
      return track === 'Na' ? text(-.435, -.68) : text(.435, .69)
  }
}

export function project(frame: LabFrame) {
  const c = camera(frame)
  const scene = sampleField(frame)
  const byAtom = new Map<Atom, Disc>()
  const discs = scene.atoms.map(atom => {
    const [u, v, z] = atom.p
    const radius = c.radius / (1 - z * .17)
    const disc = { x: c.x + u * radius, y: c.y + v * radius, r: radius * atom.r, atom }
    byAtom.set(atom, disc)
    return disc
  }).sort((a, b) => a.atom.p[2] - b.atom.p[2])
  const labels = scene.markers.map(m => caption(m, byAtom.get(m.atom)!, scene, c))
    .filter((entry): entry is Caption => Boolean(entry))
  const target = labels.find(({ marker }) => !!marker.track && marker.track === scene.selected)
  return { c, byAtom, discs, scene, labels, target }
}

export function hitMicro(frame: LabFrame, x: number, y: number): Track | null {
  if (frame.lens.zoom < .92) return null
  const { discs, labels } = project(frame)
  let best: Track | null = null
  let margin = Infinity
  for (const disc of discs) {
    if (!disc.atom.track || disc.atom.alpha < .55) continue
    const d = Math.hypot(disc.x - x, disc.y - y) - disc.r
    if (d <= 9 && d <= margin) {
      margin = d
      best = disc.atom.track
    }
  }
  if (margin <= 0) return best
  for (const label of labels) {
    if (!label.marker.track) continue
    if (Math.abs(x - label.x) <= label.width * .5 + 7 && Math.abs(y - label.y) <= label.size * .55 + 7) return label.marker.track
  }
  return best
}
