import * as T from 'three'
import { samples, type Snapshot } from './replay'

/** Render in the ship's local lunar frame, with the same curvature term.
 * An open hoop marks the previous footprint, not a target or a collider. */
export function trail(color: number, previous = false) {
  const group = new T.Group()
  const tube = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(samples * 3), 3)
  tube.setAttribute('position', positions)
  const ink = new T.LineBasicMaterial({ color, transparent: true, opacity: .92, depthWrite: false })
  const line = new T.Line(tube, ink)
  line.frustumCulled = false
  line.renderOrder = previous ? 8 : 9
  const hoop = new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => {
    const a = i * Math.PI / 32
    return new T.Vector3(5 * Math.cos(a), 0, 5 * Math.sin(a))
  })), ink)
  hoop.renderOrder = line.renderOrder
  group.add(line, hoop)
  group.visible = false
  let last: Snapshot | undefined
  function draw(points?: readonly Snapshot[]) {
    const next = points?.at(-1)
    group.visible = !!next && !!points && points.length > 1
    if (!next || !points || last === next) return
    last = next
    points.forEach(({ flight: { x, y, z } }, i) => positions.setXYZ(i, x, y - (x*x + z*z) / 3474800 + .45, z))
    positions.needsUpdate = true
    tube.setDrawRange(0, points.length)
    hoop.visible = next.flight.state !== 'flying'
    hoop.position.fromBufferAttribute(positions, points.length - 1)
    hoop.rotation.set(next.flight.bank, 0, -next.flight.lean, 'ZXY')
  }
  return { group, draw, dispose() { tube.dispose(); hoop.geometry.dispose(); ink.dispose() } }
}
