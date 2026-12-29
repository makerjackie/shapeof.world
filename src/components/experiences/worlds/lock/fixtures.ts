import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { finish } from './hardware'
import { teeth } from './blade'
import { CUTS, type Point } from './model'

export type Rig = {
  stock: Record<string, T.BufferGeometry>
  metal: T.ShaderMaterial
  wood: T.ShaderMaterial
  seam: T.ShaderMaterial
}
export function mount(g: T.BufferGeometry, parent: T.Object3D, m: T.Material, x = 0, y = 0, z = 0) {
  const part = new T.Mesh(g, m)
  part.position.set(x, y, z)
  parent.add(part)
  return part
}
export function group(parent?: T.Object3D, x = 0, y = 0, z = 0) {
  const part = new T.Group()
  parent?.add(part)
  part.position.set(x, y, z)
  return part
}
export const box = (w: number, h: number, d: number, r: number, metal = 0, gloss = 0, steps = 2) =>
  finish(new RoundedBoxGeometry(w, h, d, steps, r), metal, gloss)
export function turn(path: Point[], finishId: number, sides = 64, shine = 0.3) {
  return finish(
    new T.LatheGeometry(
      path.map(([r, y]) => new T.Vector2(r, y)),
      sides,
    ),
    finishId,
    shine,
  )
}

export function batch(parts: T.BufferGeometry[]) {
  return mergeGeometries(
    parts.map(g => {
      const plain = g.index ? g.toNonIndexed() : g
      plain.deleteAttribute('uv')
      return plain
    }),
  )
}

export function dial(r: number, h: number, metal: number, shine = 0.42, sides = 52) {
  const t = Math.min(h * 0.25, r * 0.13)
  return turn(
    [
      [0, 0],
      [r - t, 0],
      [r - t * 0.27, t * 0.2],
      [r, t],
      [r, h - t],
      [r - t * 0.27, h - t * 0.23],
      [r - t, h],
      [0, h],
    ],
    metal,
    sides,
    shine,
  ).rotateX(Math.PI / 2)
}
export function screw(r: number, x: number, y: number, z: number, rotation: number, metal = 4) {
  return [
    dial(r, r * 0.3, metal, 0.37, 32).translate(x, y, z),
    box(r * 1.53, r * 0.174, 0.04, 0.012, 5, 0.05, 1)
      .rotateZ(rotation)
      .translate(x, y, z + r * 0.3),
  ]
}

export function slab(path: Point[], depth: number, bevel: number, kind: number, holes: Point[][] = []) {
  const shape = new T.Shape(path.map(([x, y]) => new T.Vector2(x, y)))
  for (const poly of holes) shape.holes.push(new T.Path(poly.map(([x, y]) => new T.Vector2(x, y))))
  return finish(
    new T.ExtrudeGeometry(shape, {
      depth: depth - 2 * bevel,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelThickness: bevel,
      bevelSize: bevel,
      curveSegments: 32,
    }).translate(0, 0, -depth / 2 + bevel),
    kind,
  )
}
export function circle(x: number, y: number, r: number, n = 56): Point[] {
  return Array.from({ length: n }, (_, i) => [
    x + r * Math.cos((i * 2 * Math.PI) / n),
    y + r * Math.sin((i * 2 * Math.PI) / n),
  ])
}

export function keyBody(rig: Rig, parent: T.Object3D, cuts: readonly number[] = CUTS, gold = false) {
  let blank = rig.stock.key
  if (gold) {
    // Keep the nickel bow and brass bow in separate interleaved buffers.
    blank = blank.clone()
    const kind = blank.getAttribute('finish')
    for (let i = 0; i < kind.count; i++) kind.setX(i, 18)
  }
  const body = mount(blank, parent, rig.metal)
  const edge = mount(teeth(cuts, gold ? 18 : 3), body, rig.metal)
  let previous = cuts.join('')
  function recut(shape: readonly number[]) {
    const key = shape.join('')
    if (key === previous) return
    previous = key
    edge.geometry.dispose()
    edge.geometry = teeth(shape, gold ? 18 : 3)
  }
  return { body, recut }
}
