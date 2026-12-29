import * as T from 'three'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import url from './art/lock.bin?url'
import { COILS, LOWERS, PAD, PIN, STATIONS, TIP_RADIUS, UPPERS, WIRE, clamp, nose } from './model'

/** Decode the eight turned/milled pieces. See scripts/lock/build.mjs. */
export async function loadStock(signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Missing lock.bin')
  let data = new Uint8Array(await response.arrayBuffer())
  if (data[0] === 31 && data[1] === 139) {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
    data = new Uint8Array(await new Response(stream).arrayBuffer())
  }
  await MeshoptDecoder.ready
  let cursor = data.indexOf(10) + 1
  const header: [string, number, number, number, number][] = JSON.parse(
    new TextDecoder().decode(data.subarray(0, cursor)),
  )
  const stock: Record<string, T.BufferGeometry> = {}
  for (const [name, count, nv, size, ni] of header) {
    const input = new Int16Array(count * 8),
      index = new Uint32Array(size)
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(input.buffer), count, 16, data.subarray(cursor, (cursor += nv)))
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), size, 4, data.subarray(cursor, (cursor += ni)))
    const verts = new Float32Array(count * 8)
    for (let i = 0; i < verts.length; i++) {
      const k = i % 8
      verts[i] = input[i] / (k === 3 ? 1 : k === 7 || k <= 2 ? 1000 : 8192)
    }
    const buffer = new T.InterleavedBuffer(verts, 8)
    const part = (stock[name] = new T.BufferGeometry())
    part.setIndex(new T.BufferAttribute(index, 1))
    part.setAttribute('position', new T.InterleavedBufferAttribute(buffer, 3, 0))
    part.setAttribute('normal', new T.InterleavedBufferAttribute(buffer, 3, 4))
    part.setAttribute('finish', new T.InterleavedBufferAttribute(buffer, 1, 3))
    part.setAttribute('polish', new T.InterleavedBufferAttribute(buffer, 1, 7))
  }
  return stock
}

export function finish(g: T.BufferGeometry, mat: number, shine = 0) {
  const n = g.getAttribute('position').count
  g.setAttribute('finish', new T.BufferAttribute(new Float32Array(n).fill(mat), 1))
  g.setAttribute('polish', new T.BufferAttribute(new Float32Array(n).fill(shine), 1))
  return g
}
export function pin(height: number, bottom: boolean, rings = 56) {
  const points: T.Vector2[] = []
  if (bottom) {
    for (let i = 0; i <= 12; i++) {
      const r = TIP_RADIUS * Math.sin(((i / 12) * Math.PI) / 4)
      points.push(new T.Vector2(r, nose(r)))
    }
    points.push(
      new T.Vector2(PIN - 0.1, nose(PIN - 0.1)),
      new T.Vector2(PIN - 0.025, nose(PIN - 0.015)),
      new T.Vector2(PIN, nose(PIN) + 0.09),
    )
  } else {
    for (const [r, y] of [
      [0, 0],
      [PIN - 0.18, 0],
      [PIN - 0.11, 0.015],
      [PIN - 0.025, 0.085],
      [PIN, 0.15],
    ])
      points.push(new T.Vector2(r, y))
  }
  const crown = bottom
    ? [
        [PIN, 0.28],
        [PIN - 0.01, 0.23],
        [PIN - 0.058, 0.175],
        [1.17, 0.114],
        [0.88, 0.067],
        [0.54, 0.025],
        [0.28, 0.007],
        [0, 0],
      ]
    : [
        [PIN, 0.18],
        [PIN - 0.026, 0.105],
        [PIN - 0.105, 0.022],
        [PIN - 0.18, 0],
        [0, 0],
      ]
  for (const [r, y] of crown) points.push(new T.Vector2(r, height - y))
  return finish(new T.LatheGeometry(points, rings), bottom ? 9 : 10)
}

/** The spring changes pitch, not wire gauge. The shader shifts the centres
 * of the wire loops along Y using each vertex's turn fraction (polish). */
export function spring(coils = COILS) {
  const g = new T.BufferGeometry()
  const p: number[] = [],
    n: number[] = [],
    index: number[] = [],
    t: number[] = []
  const turns = coils * 40,
    sides = 12
  for (let i = 0; i <= turns; i++) {
    const turn = i / 40,
      a = turn * 2 * Math.PI + 0.57
    // Closely wound end turns sit on the pin and spring cap.
    const u = clamp((turn - 0.86) / (coils - 1.72))
    const end = WIRE * 1.09 * (turn - u * coils)
    for (let j = 0; j < sides; j++) {
      const v = (j / sides) * 2 * Math.PI,
        c = Math.cos(v),
        s = Math.sin(v),
        r = 1.095 + (c * WIRE) / 2
      p.push(Math.cos(a) * r, (WIRE / 2) * (1 + s) + end, Math.sin(a) * r)
      n.push(Math.cos(a) * c, s, Math.sin(a) * c)
      t.push(u)
      const x = i * sides + j,
        y = i * sides + ((j + 1) % sides)
      if (i > 0) index.push(x - sides, y - sides, x, x, y - sides, y)
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    const j = turns * sides
    index.push(0, i + 1, i, j, j + i, j + i + 1)
  }
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  finish(g, 11)
  g.setAttribute('polish', new T.Float32BufferAttribute(t, 1))
  return g
}

export function makeStacks(add: (g: T.BufferGeometry, parent?: T.Object3D) => T.Mesh, rotor: T.Group) {
  const helix = spring()
  return STATIONS.map((x, i) => {
    const lower = add(pin(LOWERS[i], true), rotor)
    const upper = add(pin(UPPERS[i], false))
    const coil = add(helix)
    for (const part of [lower, upper, coil]) part.position.x = x
    coil.frustumCulled = false
    return { lower, upper, coil }
  })
}

export function bolt(add: (g: T.BufferGeometry, parent?: T.Object3D) => T.Mesh, rotor: T.Group) {
  const box = (w: number, h: number, d: number, r: number, mat: number) =>
    finish(new RoundedBoxGeometry(w, h, d, 3, r), mat)
  // A bench demonstration of the linkage, kept outside the pin chambers.
  // The dark follower rides on the cam. Its top edge and the bottom of the
  // tongue are brazed side by side. The cam turns in front of the guide.
  const tongue = new T.Group()
  add(box(2.22, 2.18, PAD[1] - PAD[0], 0.064, 17), tongue).position.set(28.11, 1.09, (PAD[1] + PAD[0]) / 2)
  add(box(3.46, 10.98, 7.64, 0.49, 0), tongue).position.set(30.95, 5.49, 0)
  // Fixed case and cheeks around the sliding tongue, tied to the rear face.
  add(box(1.52, 21.5, 14.4, 0.56, 17)).position.set(33.64, 9.08, -1.86)
  add(box(7.48, 12.65, 2.04, 0.28, 17)).position.set(29.14, 11.56, -7.36)
  for (const sign of [-1, 1]) {
    add(box(3.53, 15.64, 1.42, 0.25, 17)).position.set(31.115, 11.92, sign * 4.71)
  }
  // Retainers and small slotted screws.
  function screw(x: number, y: number, z: number, r: number, parent?: T.Group) {
    const head = add(finish(new T.CylinderGeometry(r * 0.86, r, 0.35, 44), 10), parent)
    head.position.set(x, y, z)
    if (parent) head.rotation.z = -Math.PI / 2
    else head.rotation.x = Math.PI / 2
    const slot = add(box(r * 1.36, 0.188, 0.045, 0.022, 5), parent)
    slot.position.set(x + (parent ? 0.19 : 0), y, z + (parent ? 0 : 0.19))
    if (parent) slot.rotation.y = Math.PI / 2
    slot.rotateZ(x + y + z)
  }
  for (const y of [6.41, 17.39]) screw(31.11, y, 5.595, 1.01)
  for (const z of [-2.85, 2.85]) screw(29.275, 0, z, 1.29, rotor)
  return tongue
}
