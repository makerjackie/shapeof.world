/** Shapes a machine shop would make: turned, milled, knurled and engraved. Everything is generated here. */
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type Turn = [x: number, y: number, z: number]
const spun = new T.Object3D()
export const at = (g: T.BufferGeometry, x = 0, y = 0, z = 0, turn: Turn = [0, 0, 0]) => { spun.position.set(x, y, z); spun.rotation.set(...turn); spun.updateMatrix(); return g.applyMatrix4(spun.matrix) }

export const block = (w: number, h: number, d: number, edge = 0.18) => new RoundedBoxGeometry(w, h, d, 2, Math.min(edge, w / 2.01, h / 2.01, d / 2.01))
/** A turned part standing on y = 0. Profile is radius, height, from the bottom up; every corner is a crisp edge. */
export function turned(profile: readonly (readonly [number, number])[], around = 64) {
  const parts: T.BufferGeometry[] = []
  for (let i = 0; i + 1 < profile.length; i++) { const [r0, y0] = profile[i], [r1, y1] = profile[i + 1]; if (r0 === r1 && y0 === y1) continue; parts.push(new T.LatheGeometry([new T.Vector2(Math.max(r0, 1e-4), y0), new T.Vector2(Math.max(r1, 1e-4), y1)], around)) }
  return join(parts)
}
/** A plain round bar with broken edges. */
export const bar = (r: number, h: number, edge = 0.1, around = 48) => turned([[0, 0], [r - edge, 0], [r, edge], [r, h - edge], [r - edge, h], [0, h]], around)
/** A knob with cut grip around it. */
export function knurled(r: number, h: number, teeth = 44) {
  const cut = new T.CylinderGeometry(r, r, h - 0.24, teeth * 2, 1, true), p = cut.attributes.position
  for (let i = 0; i < p.count; i++) { const k = Math.round((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI) * teeth) % 2 ? 0.955 : 1; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) }
  const side = cut.toNonIndexed(); side.computeVertexNormals(); side.translate(0, h / 2, 0)
  return join([side, turned([[0, 0], [r * 0.9, 0], [r * 0.965, 0.12]]), turned([[r * 0.965, h - 0.12], [r * 0.9, h], [r * 0.72, h], [r * 0.68, h - 0.05], [0, h - 0.05]])])
}
/** Head of a socket screw: the recess is a dark part of its own. */
export const screw = (r: number, h: number) => ({ head: turned([[r, 0], [r, h - 0.07], [r - 0.07, h], [r * 0.56, h], [r * 0.52, h - 0.04]], 28), recess: new T.CylinderGeometry(r * 0.52, r * 0.52, 0.02, 6).translate(0, h - 0.03, 0) })
/** A flat outline pushed out along z, with its corners broken. */
export function pushed(points: readonly (readonly [number, number])[], depth: number, edge = 0.12, holes: readonly (readonly (readonly [number, number])[])[] = []) {
  const shape = new T.Shape(points.map(p => new T.Vector2(...p))); for (const h of holes) shape.holes.push(new T.Path(h.map(p => new T.Vector2(...p))))
  return new T.ExtrudeGeometry(shape, { depth: depth - edge * 2, bevelEnabled: edge > 0, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 1, curveSegments: 12 }).translate(0, 0, edge)
}
export const box2 = (w: number, h: number, cut = 0): [number, number][] => cut ? [[-w / 2 + cut, -h / 2], [w / 2 - cut, -h / 2], [w / 2, -h / 2 + cut], [w / 2, h / 2 - cut], [w / 2 - cut, h / 2], [-w / 2 + cut, h / 2], [-w / 2, h / 2 - cut], [-w / 2, -h / 2 + cut]] : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
export function cable(points: readonly Turn[], r: number) { return new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), 90, r, 10) }

export function join(parts: T.BufferGeometry[]) {
  const ready = parts.map(p => { const g = p.index ? p.toNonIndexed() : p; for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name); return g })
  const all = mergeGeometries(ready, false); parts.forEach(p => p.dispose()); ready.forEach(p => p.dispose())
  return all
}
/** Gathers parts by what they are made of, so a whole instrument is drawn in a few strokes. */
export class Bin<Name extends string> {
  private parts = new Map<Name, T.BufferGeometry[]>()
  add(name: Name, ...parts: T.BufferGeometry[]) { const list = this.parts.get(name) ?? []; list.push(...parts); this.parts.set(name, list); return this }
  /** Screws lie on a face; `turn` points them out of it. */
  screws(places: readonly Turn[], r: number, h: number, turn: Turn, head: Name, recess: Name) { for (const p of places) { const s = screw(r, h); this.add(head, at(s.head, ...p, turn)); this.add(recess, at(s.recess, ...p, turn)) } return this }
  build(materials: Record<Name, T.Material>, shadows = true) {
    const group = new T.Group()
    for (const [name, list] of this.parts) { const mesh = new T.Mesh(join(list), materials[name]); mesh.castShadow = mesh.receiveShadow = shadows; group.add(mesh) }
    this.parts.clear(); return group
  }
}

export function drawn(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, colour = false) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas); map.anisotropy = 8; map.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace; map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter
  return map
}
/** Fine lines left by grinding, all one way, as a roughness map. */
export function brushed(size: number, lines: number, low: number, high: number, seed = 3) {
  let a = seed; const roll = () => (a = (a * 16807) % 2147483647) / 2147483647
  const map = drawn(size, size, c => { c.fillStyle = `rgb(0 ${Math.round((low + high) * 127)} 0)`; c.fillRect(0, 0, size, size); for (let i = 0; i < lines; i++) { const v = Math.round((low + (high - low) * roll()) * 255); c.fillStyle = `rgb(0 ${v} 0 / ${0.1 + 0.32 * roll()})`; c.fillRect(roll() * size - size * 0.3, Math.floor(roll() * size), size * (0.2 + roll()), roll() < 0.85 ? 1 : 2) } })
  map.wrapS = map.wrapT = T.RepeatWrapping; return map
}
