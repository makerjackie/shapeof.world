import * as T from 'three'
import { Skin, Street, randomSequence, type Point } from './architecture-batch'
import { panels } from './architecture-signs'

const cream = 0xc3c2b8
const zinc = 0x8e9ea8
const steel = 0x415665
const graphite = 0x2c3942
const silverPaint = 0xa9bbbe
const bronzePaint = 0x95816c

function plan(x: number, y: number, z: number, w: number, d: number, bevel = 0): Point[] {
  const l = x - .5 * w, r = x + .5 * w, b = z - .5 * d, f = z + .5 * d
  if (!bevel) return [[l, y, f], [r, y, f], [r, y, b], [l, y, b]]
  const k = Math.min(bevel, w * .41, d * .41)
  return [[l+k,y,f],[r-k,y,f],[r,y,f-k],[r,y,b+k],[r-k,y,b],[l+k,y,b],[l,y,b+k],[l,y,f-k]]
}

function oval(x: number, y: number, z: number, r: number, d: number, shift: number, corners: number): Point[] {
  return Array.from({length: corners}, (_, index) => {
    const a = index * 2 * Math.PI / corners + shift
    return [x + r * Math.sin(a), y, z + d * Math.cos(a)]
  })
}

function curtain(skin: Skin, lo: Point[], hi: Point[], floors: number, tint: number, seed: number, bay = 1.91) {
  let u = seed * 11
  const row = seed * 7
  for (let i = 0; i < lo.length; i++) {
    const j = (i + 1) % lo.length
    const w = Math.hypot(lo[j][0] - lo[i][0], lo[j][2] - lo[i][2])
    const n = Math.max(1, Math.round(w / bay))
    skin.quad(lo[i], lo[j], hi[j], hi[i], tint, [u,row,u+n,row+floors])
    u += n
  }
}

function lid(skin: Skin, ring: Point[], rgb = steel) {
  for (let k = 1; k < ring.length - 1; k++) skin.quad(ring[0], ring[k], ring[k + 1], ring[k + 1], rgb)
}

function trim(s: Street, outline: Point[], thickness: number, color: number, glow = 0) {
  outline.forEach((p,i) => s.rod(p, outline[(i + 1) % outline.length], thickness, color, true, glow))
}

function serviceRoof(s: Street, x: number, y: number, z: number, width: number, mobile: boolean) {
  s.box(x, y + .92, z, 4.77, 1.84, 4.22, 0x718087)
  s.box(x, y + 1.87, z, 5.07, .11, 4.48, zinc)
  s.box(x - .8, y + .91, z + 2.12, .94, 1.8, .09, graphite)
  s.rod([x, y + 1.9, z], [x, y + 5.44, z], .062, zinc)
  s.rod([x, y + 5.44, z], [x, y + 5.59, z], .076, 0xff4735, false, 2.5)
  for (const side of [-1, 1]) {
    const off = x + side * width * .29
    s.box(off, y + .37, z - .1, 1.82, .74, 4.17, 0xa5b1b2)
    s.rod([off, y + .32, z + 1.74], [x, y + .32, z + 1.74], .084, zinc)
    for (const dx of [-.96, .96]) {
      s.rod([off, y + .74, z + dx], [off, y + .92, z + dx], .656, graphite)
      if (mobile) continue
      for (let i = -2; i <= 2; i++) s.box(off + .195 * i, y + .951, z + dx, .04, .03, i % 2 ? 1.19 : .96, zinc)
    }
  }
}

function podium(s: Street, x: number, width: number, front: number, depth: number, floors: number, tint: number, seed: number) {
  const z = front - depth * .5, y = 4.66 + floors * 3.67
  s.box(x, 4.59, z, width, .28, depth, 0xa4afad)
  s.box(x, 2.32, front - 15.21, width - .09, 4.52, Math.max(.17, (depth - 15.21) * 2), steel)
  curtain(s.glazing, plan(x, 4.73, z, width - .26, depth - .26), plan(x, y, z, width - .26, depth - .26), floors, tint, seed, 1.59)
  s.box(x, y + .07, z, width, .32, depth, 0x74858f)
  for (let i = 0; i <= floors; i++) {
    const h = 4.66 + i * 3.67
    s.box(x, h, front + .09, width, .44, .65, i === 0 ? graphite : 0x8b978e)
    s.box(x, h - .18, front + .428, width - .2, .056, .038, i === 0 ? 0xffba67 : 0x88b9cc, i === 0 ? .97 : .61)
  }
  const count = Math.round(width / 3.19)
  for (let i = 0; i <= count; i++) {
    const u = x + (width - .26) * (i / count - .5)
    s.box(u, (y + 4.66) / 2, front + .056, .143, y - 4.66, .444, 0x82979b)
    if (i % 3 === 0) s.box(u, 6.44, front + .282, .04, 3, .04, 0xffc584, .9)
  }
  return y + .23
}

function residence(s: Street, x: number, z: number, w: number, d: number, y: number, floors: number, seed: number, mobile: boolean) {
  const top = y + floors * 3.05
  curtain(s.glazing, plan(x, y, z, w, d), plan(x, top, z, w, d), floors, 0x647479, seed, 2.88)
  s.box(x, top, z, w + .21, .52, d + .33, cream)
  const f = z + d / 2
  for (let i = 0; i <= floors; i++) {
    const v = y + i * 3.05
    s.box(x, v, f + .05, w, .36, .25, cream)
    for (const side of [-1, 1]) {
      const dx = (w * .5 - 2.73) * side
      s.box(x + dx, v - .065, f + .71, 4.75, .28, 1.5, zinc)
      if (i === floors) continue
      s.box(x + dx, v + .52, f + 1.41, 4.65, .92, .08, 0x42606a)
      s.box(x + dx, v + 1.015, f + 1.43, 4.72, .054, .097, silverPaint)
      if ((i + side + seed) % 3 === 0) s.box(x + dx, v + 2.781, f + .87, 1.52, .051, .17, 0xffc892, .85)
      if (!mobile) {
        s.box(x + dx + side * 1.59, v + 1.378, f + .49, .938, .608, .713, 0xa3b0b3)
        s.rod([x + dx + side * 1.59, v + 1.378, f + .81], [x + dx + side * 1.59, v + 1.378, f + .86], .233, steel)
      }
    }
  }
  for (const dx of [-w / 2, -w / 2 + 5.36, w / 2 - 5.36, w / 2]) {
    s.box(x + dx, (y + top) / 2, f + .52, .44, top - y + .48, 1.21, cream)
  }
  for (const side of [-1, 1]) {
    s.box(x + side * w / 2, (y + top) / 2, z - d / 2 + 1.56, 1.1, top - y + 1.07, 3.26, 0x9c9b95)
  }
  serviceRoof(s, x, top + .26, z, w, mobile)
}

/** A slightly rotating, tapering office tower with a sky garden at the waist. */
function office(s: Street, roofs: Skin, mobile: boolean) {
  const n = mobile ? 20 : 32
  const x = 24.8, z = -26.34
  const rings = [0, 1, 2, 3, 4].map(i =>
    oval(x + Math.sin(i * 1.43), 5.71 + 12.44 * i, z, 10.68 - .67 * i, 9.67 - .48 * i, .133 * i, n))
  const doors = plan(x, .19, z, 14.76, 14, 1.7)
  curtain(s.glazing, doors, plan(x, 5.71, z, 14.76, 14, 1.7), 1, 0x33848f, 123)
  s.displays.front(x, 2.949, z + 7.012, 3.27, 5.28, 0xffffff, panels.wave, 1.113)
  for (const dx of [-6, 6]) {
    s.rod([x + dx, .18, -17.61], [x + dx * 1.26, 5.642, -18.84], .28, zinc)
    s.rod([x + dx, .18, -17.61], [x + dx * .52, 5.642, -16.78], .23, zinc)
  }
  for (let j = 0; j < rings.length; j++) {
    const lower = rings[j], upper = rings[j + 1]
    trim(s, lower, .142, 0xb3bfc0)
    if (j === 0 || j === 2 || j === 4) {
      lid(roofs, lower)
      trim(s, lower.map(([a,b,c]) => [a, b - .143, c]), .041, 0x85e2ef, 1.34)
    }
    if (!upper) break
    curtain(s.glazing, lower, upper, 3, 0x47879f, 17 + j, 1.59)
    for (let i = 0; i < n; i += mobile ? 2 : 1) s.rod(lower[i], upper[i], .09, zinc, true)
  }
  serviceRoof(s, x, rings[4][0][1], z, 13.62, mobile)
}

export function towers(s: Street, roofs: Skin, mobile: boolean) {
  const left = podium(s, -44.5, 27.6, -14.87, 21.55, 2, 0x5b8798, 38)
  const center = podium(s, -7.31, 41.4, -13.823, 21.19, 2, 0x598598, 87)
  const right = podium(s, 49.46, 18.33, -15.102, 22.558, 2, 0x63828c, 77)
  residence(s, -19.42, -26.97, 14.62, 13.75, center, 8, 21, mobile)
  residence(s, 49.45, -26.57, 15.87, 15.77, right, 11, 33, mobile)
  office(s, roofs, mobile)

  const x = -45.27, z = -25.93
  const footprint = plan(x, left, z, 19.71, 16.55, 2.97)
  const crown = plan(x, left + 42, z, 17.32, 15.98, 2.48)
  curtain(s.glazing, footprint, crown, 12, 0x588ba3, 62)
  lid(roofs, crown)
  crown.forEach((p, i) => {
    s.rod(footprint[i], p, .144, zinc, true)
    s.rod([p[0], p[1], p[2]], [p[0], p[1] + 2.729, p[2]], .082, 0xa6e7ed, true, 1.11)
  })
  trim(s, crown, .152, steel)
  trim(s, crown.map(([u,v,w]) => [u, v + 2.73, w]), .082, 0x9aceda, 1.26)
  serviceRoof(s, x, left + 42, z, 15, mobile)

  // A low, terraced block leaves a corridor through to the taller skyline.
  const gallery = plan(1.84, center, -25.71, 18.69, 14.49)
  const parapet = plan(1.84, center + 11.34, -25.71, 18.69, 14.49)
  curtain(s.glazing, gallery, parapet, 3, 0x4b7487, 917, 1.33)
  for (let i = 0; i <= 3; i++) {
    const y = center + i * 3.78
    s.box(1.84, y, -25.45, 19.44, .436, 16.11, 0x9ba5a1)
    s.box(1.84, y - .173, -17.38, 19.23, .047, .085, 0xeeb276, .69)
  }
  for (let i = 0; i < 37; i++) {
    if (i > 6 && i < 25) continue
    s.box(-7.21 + i * .5, center + 5.726, -17.68, .078, 11.37, .6, i % 2 ? 0xafa496 : bronzePaint)
  }
  serviceRoof(s, 1.13, center + 11.56, -25.35, 16, mobile)
}

/** Layers overlap along the sea horizon. The air gap either side of the tall spire
 * keeps its silhouette separate from the occupied blocks. */
export function skyline(parent: T.Group, wall: T.ShaderMaterial, mobile: boolean) {
  const backdrop = new T.Group()
  backdrop.name = 'Tidewater Bay · skyline'
  parent.add(backdrop)
  const facades = new Skin(), caps = new Skin(), ridge = new Skin()
  const random = randomSequence(6120)
  const swatches = [0x41748b, 0x52748b, 0x587c86, 0x4e687a, 0x4b7686]
  let id = 463
  for (let row = 0; row < (mobile ? 3 : 4); row++) {
    let x = -220 + random() * 8
    while (x < 227) {
      const width = 9 + random() * 14
      const z = -56 - row * 33 - random() * 13
      const floors = Math.round(4 + row * 2.5 + random() * (6 + row * 2.59))
      const y = floors * 3.47, depth = 10 + random() * 11
      const taper = random() > .8 ? .75 : 1
      const b = random() > .51 ? 1.7 : 0
      const tint = swatches[id++ % swatches.length]
      if (Math.abs(x + 3) > width / 2 + 10 || row === 0) {
        const top = plan(x, y, z, width * taper, depth, b)
        curtain(facades, plan(x, -3, z, width, depth, b), top, floors + 1, tint, id, 2.37)
        lid(caps, top)
        if (id % 3 !== 1) {
          const t = plan(x, y + 3, z, width * .56, depth * .66, b)
          curtain(facades, plan(x, y, z, width * .56, depth * .66, b), t, 1, steel, id + 21)
          lid(caps, t)
        }
      }
      x += width + 6 + random() * 14
    }
  }

  const levels = [[-3,23,0], [47,18,1], [81,12,2], [91,5,1], [101,.36,0]]
  const spire = levels.map(([y,w,dx]) => plan(-3 + dx, y, -99, w, w * .94, w * .26))
  for (let i = 1; i < spire.length; i++) {
    const below = spire[i - 1], top = spire[i]
    curtain(facades, below, top, Math.round((top[0][1] - below[0][1]) / 3.62), 0x649bb0, 440 + i, 1.45)
    for (let j = 0; j < top.length; j++) {
      const a = below[j], b = top[j], k = j % 4 > 1 ? -.155 : .155
      caps.quad([a[0]+k,a[1],a[2]], a, b, [b[0]+k,b[1],b[2]], 0x92deed)
    }
  }

  for (let layer = 0; layer < 3; layer++) {
    const z = -194 - layer * 42
    let previous: Point = [-438, 0, z]
    for (let i = -144; i <= 144; i++) {
      const x = i * 3, a = x + layer * 37
      const y = 22 + layer * 13 + Math.abs(x) * .042 + Math.sin(.044 * a) * 11 + Math.sin(.11 * a) * 5
        + Math.cos(.202 * a) * 2 + random() * 2.7
      const p: Point = [x,y,z]
      ridge.quad([previous[0],-22,z], [x,-22,z], p, previous, [0x1f3744,0x2e4654,0x3d5567][layer])
      previous = p
    }
  }

  ridge.quad([-244,-3,-40], [244,-3,-40], [244,-3,-212], [-244,-3,-212], 0x233342)
  const flat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, forceSinglePass: true })
  wall.transparent = true
  wall.forceSinglePass = true
  const hills = ridge.finish(backdrop, 'Sea mist and mountain ridges', flat)
  const outer = facades.finish(backdrop, 'Distant business district', wall)
  const roofs = caps.finish(backdrop, 'Distant rooftops', flat)
  hills.renderOrder = -9
  outer.renderOrder = -8
  roofs.renderOrder = -7
  return (exposure: number) => {
    const amount = T.MathUtils.smoothstep(exposure, .015, .64)
    backdrop.visible = amount < .999
    flat.opacity = wall.uniforms.uFade.value = 1 - amount
  }
}
