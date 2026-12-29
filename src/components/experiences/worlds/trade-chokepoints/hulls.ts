/**
 * Four small ships, one unit long, bow towards +x, built from a handful of flat faces so that a few hundred of them cost little.
 * They are broader and taller than real ones, so they can still be told apart when they are twenty pixels long.
 * `tint` marks faces that take a colour of their own on every ship: 0 none, otherwise which block it is.
 */
import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { Cargo } from './network'

type P = readonly [number, number, number]
class Yard {
  position: number[] = []; normal: number[] = []; color: number[] = []; tint: number[] = []
  private paint = new Color()
  private block = 0
  face(points: readonly P[], colour: string, tint = 0) {
    const [a, b, c] = points, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1
    this.paint.set(colour).convertLinearToSRGB()
    for (let i = 1; i < points.length - 1; i++) for (const p of [points[0], points[i], points[i + 1]]) {
      this.position.push(...p); this.normal.push(n[0] / l, n[1] / l, n[2] / l); this.color.push(this.paint.r, this.paint.g, this.paint.b); this.tint.push(tint)
    }
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: string, tinted = false) {
    const t = tinted ? ++this.block : 0, f = (points: P[]) => this.face(points, colour, t)
    f([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]])
    f([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])
    f([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]])
    f([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]])
    f([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]])
  }
  /** The sides of a hull and its deck. `boot` is the red below the waterline that shows when she is light. */
  hull(beam: number, height: number, side: string, deck: string, boot = '#a8402c') {
    const b = beam / 2, plan: [number, number][] = [[.5, 0], [.455, b * .42], [.385, b * .84], [.3, b], [-.44, b], [-.495, b * .8], [-.495, -b * .8], [-.44, -b], [.3, -b], [.385, -b * .84], [.455, -b * .42]]
    const low = plan.map(([x, z]) => [x > .3 ? .3 + (x - .3) * .74 : x, z * .9] as const), band = height * .2
    plan.forEach(([x, z], i) => {
      const n = (i + 1) % plan.length, [x2, z2] = plan[n], [lx, lz] = low[i], [lx2, lz2] = low[n], m = .2
      const mid: P = [lx + (x - lx) * m, band, lz + (z - lz) * m], mid2: P = [lx2 + (x2 - lx2) * m, band, lz2 + (z2 - lz2) * m]
      this.face([[lx2, 0, lz2], [lx, 0, lz], mid, mid2], boot)
      this.face([mid2, mid, [x, height, z], [x2, height, z2]], side)
    })
    this.face(plan.map(([x, z]) => [x, height, z] as P).reverse(), deck)
  }
  dome(x: number, y: number, r: number, colour: string) {
    const ring = 9, up = 3, at = (i: number, j: number): P => { const a = i / ring * Math.PI * 2, e = j / up * Math.PI / 2; return [x + Math.cos(a) * Math.cos(e) * r, y + Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r] }
    for (let i = 0; i < ring; i++) for (let j = 0; j < up; j++) this.face(j === up - 1 ? [at(i + 1, j), at(i, j), at(i, up)] : [at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1)], colour)
  }
  done() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3)); g.setAttribute('tint', new BufferAttribute(new Float32Array(this.tint), 1))
    return g
  }
}

export function hull(kind: Cargo, large = false) {
  const y = new Yard()
  if (kind === 'container') {
    const b = .2, d = .075
    y.hull(b, d, large ? '#2f6b4d' : '#274b63', '#8d6a55')
    // Bays of boxes, three across, in uneven piles.
    const bays = large ? 11 : 6, from = -.45, to = .37, step = (to - from) / bays, house = large ? 3 : 1
    for (let i = 0; i < bays; i++) {
      if (i === house) continue
      const taper = i === bays - 1 ? .66 : 1, rows = 3, w = (b * .96 * taper) / rows
      for (let r = 0; r < rows; r++) {
        const tall = .05 + ((i * 5 + r * 3 + (i * r) % 4) % 4) * .011 + (large ? .012 : 0)
        y.box(from + i * step + .008, from + (i + 1) * step - .008, d, d + tall, -b * .48 * taper + r * w + .002, -b * .48 * taper + (r + 1) * w - .002, '#ffffff', true)
      }
    }
    const h = from + house * step
    y.box(h + step * .2, h + step * .62, d, d + .135, -b * .47, b * .47, '#fbfaf4')
    y.box(h - step * .02, h + step * .16, d, d + .12, -.026, .026, large ? '#2f6b4d' : '#d9653b')
  } else if (kind === 'crude') {
    const b = .22, d = .066
    y.hull(b, d, '#5b2f2a', '#b5573d', '#3d3a3a')
    y.box(-.3, .36, d, d + .014, -.014, .014, '#f0dcc0'); y.box(-.02, .02, d, d + .017, -b * .43, b * .43, '#f0dcc0')
    for (const x of [-.2, .14, .28]) y.box(x, x + .008, d, d + .009, -b * .44, b * .44, '#8f4231')
    y.box(-.45, -.36, d, d + .1, -b * .42, b * .42, '#fbfaf4'); y.box(-.485, -.455, d, d + .115, -.028, .028, '#e3b448')
  } else if (kind === 'lng') {
    const b = .2, d = .078
    y.hull(b, d, '#2d6f86', '#c9ddd9')
    for (const x of [.27, .1, -.07, -.24]) y.dome(x, d - .004, .078, '#fdfbf3')
    y.box(-.46, -.365, d, d + .115, -b * .43, b * .43, '#fbfaf4'); y.box(-.49, -.465, d, d + .12, -.025, .025, '#d9653b')
  } else {
    const b = .2, d = .07
    y.hull(b, d, '#3c4a45', '#74856f')
    for (let i = 0; i < 6; i++) y.box(-.28 + i * .108, -.2 + i * .108, d, d + .02, -b * .33, b * .33, i % 2 ? '#e6cf94' : '#dcbf7a')
    y.box(-.45, -.36, d, d + .1, -b * .42, b * .42, '#fbfaf4'); y.box(-.485, -.455, d, d + .11, -.026, .026, '#3f7d6a')
  }
  return y.done()
}
/** The bar of a gate: one unit long from its hinge, red and white. */
export function bar() {
  const y = new Yard(), n = 9
  for (let i = 0; i < n; i++) y.box(i / n * 1.06 - .03, (i + 1) / n * 1.06 - .03, .1, .185, -.043, .043, i % 2 ? '#fffaf0' : '#cf3a22', false)
  return y.done()
}
export function posts() {
  const y = new Yard()
  for (const x of [0, 1]) { y.box(x - .07, x + .07, 0, .1, -.08, .08, '#f7efdd'); y.box(x - .045, x + .045, .1, .24, -.055, .055, '#5b4636') }
  return y.done()
}
