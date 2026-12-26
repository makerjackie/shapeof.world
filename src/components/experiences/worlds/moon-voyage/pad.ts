/** Launch Complex 39A. Local +X points to the tower. The flame trench runs along Z. */
import * as T from 'three'
import { Kit, looks, put, type Look } from './kit'
import { ease, vec } from './math'
import { release } from './ascent'
import { deckPorts, deluge } from './deluge'

const deck = -1.38
const cx = 18.3, half = 6.1, level = 6.1
const rust: Look = [0.245, 0.028, 0.012, 0.14, 0.74, -3]
const sunRed: Look = [0.447, 0.069, 0.026, 0.11, 0.68, -3]
const oxide: Look = [0.12, 0.024, 0.013, 0.27, 0.77, -3]
const charcoal: Look = [0.072, 0.081, 0.084, 0.38, 0.61, -3]
const rail: Look = [0.68, 0.39, 0.095, 0.28, 0.48, 0]
const plate: Look = [0.164, 0.187, 0.199, 0.45, 0.57, -3]
const pipe: Look = [0.263, 0.285, 0.29, 0.6, 0.55, -3]
const floor: Look = [0.097, 0.111, 0.118, 0.39, 0.72, -4]
const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const

function railing(k: Kit, a: T.Vector3, b: T.Vector3, n: number) {
  const rise = vec(0, 1.08, 0)
  for (const height of [0.57, 1]) k.rod(rail, a.clone().addScaledVector(rise, height), b.clone().addScaledVector(rise, height), 0.037, 4)
  for (let i = 0; i <= n; i++) {
    const foot = a.clone().lerp(b, i / n)
    k.rod(rail, foot, foot.clone().add(rise), 0.037, 4)
  }
}

function platform(k: Kit, fine: boolean) {
  const h = 7.6, pit = 7.1, top = deck
  // Steel platform, supported over the trench by concrete pedestals.
  for (const s of [-1, 1]) {
    const edge = s < 0 ? -23 : 36, w = Math.abs(edge) - pit, x = (edge + s * pit) / 2
    k.box(floor, w, h, 41.2, x, top - h / 2, 0)
    k.box(floor, pit * 2, h, 20.6 - pit, 0, top - h / 2, s * (20.6 + pit) / 2)
    for (const z of [-17, 0, 17]) {
      k.box(looks.concrete, 5.6, 6.6, 4.8, x, -12.2, z)
      k.box(charcoal, 6, 0.72, 5.3, x, -9.32, z)
    }
    k.box(charcoal, 0.72, h, pit * 2, s * (pit + 0.34), top - 3.78, 0)
    k.box(charcoal, pit * 2, h, 0.7, 0, top - 3.78, s * (pit + 0.34))
    k.box(looks.concrete, 2, 5.8, 88, s * 9.3, -12.7, 0)
    // Strakes and open equipment bays.
    for (let i = 0; i < 18; i++) {
      const px = -21.5 + i * 3.25
      k.box(charcoal, 2.85, 2.14, 0.09, px, -4.22, 20.62 * s)
      for (let j = 0; j < 4; j++) k.box(plate, 2.8, 0.17, 0.14, px, -5 + 0.52 * j, s * 20.69)
      k.box(pipe, 0.17, h - 0.2, 0.22, px + 1.55, top - h / 2, s * 20.71)
    }
    for (const y of [-1.47, -6.2, -8.96]) k.box(looks.grey, 59.4, 0.24, 0.39, 6.5, y, s * 20.7)
    railing(k, vec(-23, top, s * 20.5), vec(36, top, s * 20.5), 27)
    railing(k, vec(edge, top, -20.5), vec(edge, top, 20.5), 19)
    for (let i = 0; i < 7; i++) {
      const z = s * (8 + i * 1.75)
      k.box(charcoal, 54, 0.023, 0.042, 5.1, top + 0.007, z)
      k.box(looks.grey, 0.065, 0.025, 13.17, i * 2.3 - 6.9, top + 0.01, 13.98 * s)
    }
    // Lines to the tower and water headers around the exhaust opening.
    for (let i = 0; i < 4; i++) {
      const y = top + 0.26 + i * 0.37
      k.rod(i === 1 ? rust : pipe, vec(4.8, y, s * 13), vec(34, y, s * 13), 0.158, 8)
      k.rod(pipe, vec(4.8, y, s * 13), vec(4.8, y, s * 8.3), 0.158, 8)
      for (let j = 0; j < 5; j++) k.box(charcoal, 0.17, 1.8, 0.68, 6 + j * 6, top + 0.84, s * 13)
    }
    // Deluge lines run round the edge of the exhaust opening.
    for (const d of [7.44, 7.89]) {
      k.rod(d > 7.5 ? pipe : rust, vec(-6.68, top + 0.18, d * s), vec(6.68, top + 0.18, d * s), 0.12, 9)
      k.rod(pipe, vec(d * s, top + 0.15, -6.68), vec(d * s, top + 0.15, 6.68), 0.13, 9)
    }
    for (const f of [-1, 1]) {
      // Two concentric headers turn the corner over the edge of the trench.
      for (const d of [7.44, 7.89]) {
        const path = new T.CatmullRomCurve3(Array.from({ length: 5 }, (_, i) => {
          const q = i * Math.PI / 8
          return vec(s * (6.68 + (d - 6.68) * Math.cos(q)), top + .15 + .03 * i / 4, f * (6.68 + (d - 6.68) * Math.sin(q)))
        }))
        k.add(d < 7.5 ? rust : pipe, new T.TubeGeometry(path, fine ? 8 : 5, .126, 9, false))
        for (const u of [2.1, 4.8, 6.59]) {
          for (const [x, z, dx, dz] of [[d, u, 0, .046], [u, d, .046, 0]]) {
            const y = top + (dx ? .18 : .15)
            k.rod(plate, vec(s * x - dx, y, f * z - dz), vec(s * x + dx, y, f * z + dz), .154, 10)
            if (fine) k.box(looks.steel, .082, .073, .084, s * x, y + .154, f * z)
          }
        }
      }
    }
  }
  for (const { port, dir } of deckPorts) {
    const bottom = port.clone().setY(top + .16), bend = port.clone().setY(top + .52)
    k.rod(rust, bottom, bend, .119, 8)
    k.rod(pipe, bend, bend.clone().addScaledVector(dir,.32).setY(top + .56), .115, 9, .066)
    k.rod(plate, bend.clone().addScaledVector(dir,.20).setY(top + .55), bend.clone().addScaledVector(dir,.26).setY(top + .56), .108, 9)
  }
  // Three tail service masts with protective housings.
  for (const a of [0.34, 2.78, 3.49]) {
    const at = put(0, 0, 0, 0, a)
    const pos = (x: number, y: number, z: number) => vec(x, y, z).applyMatrix4(at)
    k.add(charcoal, new T.BoxGeometry(2.25, 5.22, 2.58), at.clone().multiply(put(0, 1.2, 9.29)))
    k.add(plate, new T.BoxGeometry(2.14, 3.65, 1.95), at.clone().multiply(put(0, 4.37, 8.46, -0.61)))
    for (const sign of [-1, 1]) {
      for (const y of [-1.08, -0.95, 0.37, 1.81, 3.57]) {
        k.rod(plate, pos(1.145 * sign, y, 8.08), pos(1.145 * sign, y, 10.56), 0.059, 4)
      }
      k.rod(pipe, pos(sign * 1.15, deck, 8.04), pos(sign * 1.15, 3.68, 8.04), 0.068)
      k.rod(pipe, pos(sign * 1.08, 3.81, 7.67), pos(sign * 1.08, 5.1, 6.79), 0.048)
      for (const y of [-0.75, 0.66, 2.1]) {
        k.add(plate, new T.BoxGeometry(0.11, 1.19, 1.82), at.clone().multiply(put(1.12 * sign, y + 0.48, 9.23)))
        for (let l = 0; l < 7; l++) {
          const height = y + 0.1 + 0.12 * l
          k.rod(charcoal, pos(sign * 1.19, height, 8.66), pos(sign * 1.19, height, 9.77), 0.039, 4)
        }
      }
    }
    for (let j = 0; j < 5; j++) {
      const dx = -0.81 + j * 0.4
      k.rod(pipe, pos(dx, deck, 10.66), pos(dx, 3.78, 10.66), 0.1)
      k.rod(pipe, pos(dx, 3.78, 10.66), pos(dx, 6.08, 8.34), 0.1)
    }
  }
}

/** The same braced storey is repeated up the tower in one instanced draw. */
function towerLevel(fine: boolean) {
  const k = new Kit()
  for (let i = 0; i < 4; i++) {
    const [x, z] = legs[i], [u, v] = legs[(i + 1) % 4]
    const a = vec(x * half, 0, z * half), b = vec(u * half, 0, v * half)
    k.box(rust, 0.57, level, 0.57, a.x, level / 2, a.z)
    k.box(sunRed, 0.82, 0.62, 0.82, a.x, 0.34, a.z)
    k.rod(oxide, a, b, 0.39, 4)
    k.rod(sunRed, a.clone().setY(0.24), b.clone().setY(0.24), 0.22, 4)
    const mid = a.clone().lerp(b, 0.5).setY(level)
    k.rod(rust, a, mid, 0.224, 4); k.rod(sunRed, b, mid, 0.224, 4)
    k.rod(rust, a.clone().lerp(b, 0.5), mid, 0.113, 4)
    if (fine) railing(k, a.clone().setY(0.35), b.clone().setY(0.35), 6)
  }
  k.box(charcoal, 11.9, 0.22, 11.9, 0, 0.06, 0)
  k.box(plate, 3.54, level, 3.38, 1.34, level / 2, -1.11)
  k.box(looks.grey, 1.69, 2.45, 0.17, 1.34, 1.5, 0.61)
  k.rod(plate, vec(-5, 0.23, 3.33), vec(4.6, level, 3.33), 0.35, 4)
  k.rod(rail, vec(-5, 1.42, 3.74), vec(4.6, level + 1.15, 3.74), 0.051, 5)
  if (fine) for (let j = 0; j < 16; j++) k.box(plate, 0.68, 0.09, 1.24, -5 + 0.6 * j, 0.45 + j * (level / 16), 3.33)
  return k
}

function tower(k: Kit, fine: boolean) {
  const height = 18 * level, roof = height + deck
  // Cryogenic pipes and cable risers, seen through the truss.
  for (let i = 0; i < 11; i++) {
    const x = cx + (i < 6 ? -4.3 : 4.9), z = (i % 6) * 1.51 - 3.87, r = [0.34, 0.17, 0.23, 0.28][i % 4]
    k.rod([pipe, charcoal, rust, looks.grey][i % 4], vec(x, deck, z), vec(x, roof, z), r, 8)
    if (fine) for (let j = 1; j < 18; j++) k.rod(oxide, vec(x, deck + j * level + 0.4, z), vec(x, deck + j * level + 0.61, z), r + 0.08, 6)
  }
  // The equipment on the outside breaks up the open steelwork. Route the
  // insulated lines into the tower at different levels, with collars at the bends.
  for (const [i, top] of [7, 8, 10, 11, 13, 15, 16].entries()) {
    const x = cx + 0.26 + i * 0.64, z = half + 0.39, y = deck + top * level + 1.96
    const colour = [rust, pipe, looks.grey, oxide, pipe, charcoal, looks.white][i]
    const radius = i === 1 || i === 4 ? 0.23 : 0.145
    k.rod(colour, vec(x, deck, z), vec(x, y - 0.65, z), radius, 8)
    k.rod(colour, vec(x, y - 0.72, z), vec(x, y, z - 0.65), radius, 8)
    k.rod(colour, vec(x, y, z - 0.58), vec(x, y, z - 2.75), radius, 8)
    if (fine) for (let j = 1; j <= top; j += 2) {
      const h = deck + j * level + 0.95
      k.rod(plate, vec(x, h, z), vec(x, h + 0.23, z), radius + 0.056)
    }
  }
  for (let i = 0; i <= 16; i++) {
    const y = deck + level * i
    k.box(oxide, 4.9, 0.19, 1.06, cx + 2.12, y + 0.15, half + 0.36)
    if ([2, 3, 6, 10, 11, 14, 16].includes(i)) {
      const x = cx - 3.46
      k.box(i > 12 ? looks.grey : plate, 4.03, 3.37, 4.27, x, y + 1.94, 3.28)
      if (fine) for (let j = 0; j < 3; j++) {
        k.box(looks.glass, 0.94, 0.69, 0.14, x - 1.12 + 1.17 * j, y + 2.37, 5.44)
      }
      k.box(rust, 5.9, 0.24, 2.33, x, y + 0.12, half + 0.33)
      railing(k, vec(x - 2.88, y + 0.26, half + 1.43), vec(x + 2.88, y + 0.26, half + 1.43), 4)
      for (const dx of [-2.68, 2.68]) {
        k.rod(oxide, vec(x + dx, y + 0.11, half + 1.37), vec(x + dx, y - 1.94, half), 0.119, 4)
        k.rod(rail, vec(x + dx, y + 1.34, half), vec(x + dx, y + 1.34, half + 1.43), 0.047, 4)
      }
    }
    if (i % 3 === 1) {
      const x = cx - half - 0.4
      k.rod(rust, vec(x + 0.57, y + 0.33, 4.61), vec(x - 1.22, y + 2.16, 4.61), 0.15, 4)
      for (const z of [4.27, 4.98]) {
        k.box(plate, 0.45, 0.66, 0.69, x - 1.23, y + 2.22, z, 0, 0, 0.25)
        k.box(looks.white, 0.07, 0.55, 0.57, x - 1.48, y + 2.16, z, 0, 0, 0.25)
      }
    }
  }
  k.box(rust, 12.8, 0.48, 12.8, cx, roof, 0)
  k.box(looks.white, 4.8, 3.4, 3, cx - 2.5, roof + 1.86, 2.6)
  k.box(charcoal, 4.45, 1.08, 0.15, cx - 2.5, roof + 2.62, 4.12)
  k.rod(oxide, vec(cx, roof, 0), vec(cx, roof + 5.3, 0), 2, 12)
  // Deck joints, hatches, service rails and the cable runs by the crane.
  const ledge = roof + .255
  for (const side of [-1, 1]) {
    railing(k, vec(cx - 6.2, ledge, side*6.23), vec(cx + 6.2, ledge, side*6.23), 7)
    railing(k, vec(cx + side*6.2, ledge, -6.23), vec(cx + side*6.2, ledge, 6.23), 7)
    for (let j = 0; j < 3; ++j) {
      const z = (3.41 + j*.26)*side
      k.rod(j===1 ? pipe : charcoal, vec(cx - 5.9, ledge+.16, z), vec(cx + 5.3, ledge+.16, z), .083, 7)
      k.rod(oxide, vec(cx - 5.4, ledge, z), vec(cx - 5.4, ledge+.3, z), .112, 6)
    }
    for (let j = 1; j < 5; j++) {
      const x = cx + j*1.23*side
      k.box(oxide, .045,.053,12.32, x,ledge,0)
      k.box(oxide, 12.34,.053,.045, cx,ledge,1.29*j*side)
      k.box(plate, .17,.32,1.13, x,ledge+.14,-3.63)
    }
  }
  for (const dx of [-3.8,-1.25]) {
    k.box(plate, 1.79,.19,1.76, cx+dx,roof+3.64,2.62)
    if (fine) for (let i = 0; i < 9; i++) k.box(charcoal, .076,.051,1.39, cx+dx+.16*(i-4),roof+3.76,2.62)
  }
  k.box(charcoal,1.17,.08,1.54,cx-4.2,ledge+.042,-1.26)
  k.box(plate,.94,.12,1.21,cx-4.2,ledge+.092,-1.26)
  const boom = (x: number, y: number, z: number) => vec(cx + x, roof + y, z)
  for (const s of [-1, 1]) {
    for (const y of [5.1, 6.9]) k.rod(sunRed, boom(-7, y, s), boom(17, y, s), 0.18, 4)
    for (let j = -7; j < 17; j += 2) k.rod(rust, boom(j, j % 4 === 1 ? 6.9 : 5.1, s), boom(j + 2, j % 4 === 1 ? 5.1 : 6.9, s), 0.11, 4)
    k.rod(oxide, boom(-6, 6.9, s), boom(0, 12.2, 0), 0.094)
    k.rod(oxide, boom(0, 12.2, 0), boom(16, 6.9, s), 0.094)
    k.rod(rust, boom(0, 6.9, s), boom(0, 12.2, 0), 0.126)
    k.rod(charcoal, boom(16, 5.1, s * 0.27), boom(16, 1.2, s * 0.12), 0.035)
  }
  k.box(oxide, 3.26, 2.19, 2.31, cx - 6, roof + 5.8, 0)
  k.box(rail, 0.65, 0.65, 0.71, cx + 16, roof + 1, 0)
  k.rod(looks.white, boom(0, 12, 0), boom(0, 16.7, 0), 0.13, 7, 0.052)
  // Slide wires and the service lines connecting the tower to the pad.
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    k.rod(charcoal, vec(cx + half, 98, s * (3 + i)), vec(322, -13, s * (87 + i * 4)), 0.038, 4)
  }
}

function swingArm(ship: T.Material, parent: T.Group, y: number, i: number) {
  const k = new Kit(), length = cx - half - [5.15, 5.15, 5.13, 5.1, 5.1, 5.07, 3.42, 2.7, 2.12][i]
  for (const z of [-1.1, 1.1]) {
    for (const dy of [0, 1.84]) k.rod(rust, vec(0, dy, z), vec(-length, dy, z * 0.82), 0.136, 4)
    for (let j = 0; j < 6; j++) {
      const at = (v: number) => vec(-length * v / 6, v % 2 ? 1.84 : 0, z * (1 - 0.03 * v))
      k.rod(sunRed, at(j), at(j + 1), 0.093, 4)
    }
    k.rod(rail, vec(0, 1.06, z), vec(-length, 1.06, z * 0.82), 0.037, 4)
    k.rod(pipe, vec(0, -0.26, z * 0.75), vec(-length, -0.26, z * 0.75), 0.113, 7)
  }
  k.box(plate, length, 0.18, 2.18, -length / 2, 0, 0)
  k.box(i === 8 ? looks.white : pipe, i === 8 ? 3.9 : 0.7, i === 8 ? 2.62 : 1.8, 2.39, -length + (i === 8 ? 1.85 : 0.22), 0.95, 0)
  if (i === 8) {
    // The clean room at the crew access end is still visible when parked.
    k.box(looks.white, 4.08, 0.19, 2.63, -length + 1.85, 2.33, 0)
    k.box(plate, 4.08, 0.16, 2.63, -length + 1.85, -0.38, 0)
    k.box(looks.white, length - 3.8, 2.23, 2, -(length - 3.8) / 2, 1.12, 0)
    for (const sign of [-1, 1]) {
      k.box(looks.grey, 0.99, 2.07, 0.08, -length + 2.88, 0.91, sign * 1.2)
      for (const dx of [0.57, 1.65, 2.87]) {
        k.box(looks.glass, 0.61, 0.47, 0.11, -length + dx, 1.44, sign * 1.23)
      }
    }
  } else {
    // The hanging cable loops must swing with the truss, including on rewind.
    for (const sign of [-1, 1]) {
      const cable = (j: number) => vec(-length * j / 8, -0.28 - 0.64 * Math.sin(Math.PI * j / 8), sign * 0.72)
      for (let j = 0; j < 8; j++) k.rod(charcoal, cable(j), cable(j + 1), 0.079)
      k.rod(looks.grey, vec(0, 1.85, sign * 0.69), vec(-length, 1.85, sign * 0.69), 0.16, 8)
    }
  }
  k.rod(oxide, vec(0, -0.5, 0), vec(0, 2.68, 0), 0.45, 12)
  const pivot = new T.Group()
  pivot.add(k.mesh(ship)); pivot.position.set(cx - half, y, 0); parent.add(pivot)
  return pivot
}

/** Four separate pivots free the thrust structure at first motion. */
function holdDown(ship: T.Material, base: Kit, root: T.Group, a: number) {
  const at = put(0, 0, 0, 0, a)
  const point = (x: number, y: number, z: number) => vec(x, y, z).applyMatrix4(at)
  const k = new Kit()
  base.add(charcoal, new T.BoxGeometry(2.48, 0.47, 3.44), at.clone().multiply(put(0, deck + 0.22, 7.59)))
  for (const s of [-1, 1]) {
    const strut = (start: T.Vector3, end: T.Vector3, size: number) => {
      const near = (t: number) => start.clone().lerp(end, t)
      base.rod(plate, start, end, size * 0.76, 12)
      base.rod(charcoal, start, near(0.58), size, 12)
      for (const t of [0.08, 0.12, 0.5, 0.54, 0.58, 0.74, 0.82]) {
        base.rod(t === 0.54 ? rust : pipe, near(t - 0.009), near(t + 0.009), size * (t > 0.6 ? 0.84 : 1.09), 12)
      }
    }
    strut(point(s * 0.77, deck + 0.35, 8.7), point(s * 0.62, 1.19, 6.1), 0.32)
    base.rod(plate, point(s * 0.73, deck + 0.35, 6.72), point(s * 0.62, 1.19, 6.1), 0.29, 6)
    strut(point(s * 0.98, deck + 0.35, 9.2), point(s * 0.98, 0.83, 7.17), 0.18)
    const x = s * 1.038
    for (const z of [6.28, 7.04, 7.74, 8.53, 9.1]) base.rod(looks.steel, point(x, deck + 0.45, z), point(x, deck + 0.58, z), 0.092, 6)
    for (const [inner, outer, r] of [[0.88, 1.01, 0.46], [1.01, 1.06, 0.36], [1.06, 1.08, 0.24], [1.08, 1.14, 0.14]]) {
      base.rod(outer > 1.06 ? charcoal : pipe, point(s * inner, 1.15, 6.1), point(s * outer, 1.15, 6.1), r, 16)
    }
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4
      const y = 1.15 + 0.3 * Math.cos(a), z = 6.1 + 0.3 * Math.sin(a)
      base.rod(looks.dark, point(s * 1.05, y, z), point(s * 1.11, y, z), 0.035, 6)
    }
    // Flexible hydraulic returns bend past the two ends of the bearing.
    for (let j = 0; j < 2; j++) {
      const hose = [point(s * (0.41 + j * 0.13), -0.97, 9.02), point(s * (0.27 + j * 0.1), -0.12, 8.92),
        point(s * (0.30 + j * 0.1), 0.68, 7.57), point(s * (0.34 + j * 0.11), 0.93, 6.68),
        point(s * (0.32 + j * 0.09), 0.89, 6.18)]
      base.add(j ? plate : looks.dark, new T.TubeGeometry(new T.CatmullRomCurve3(hose), 13, 0.043, 6, false))
    }
    k.box(charcoal, 0.154, 0.43, 0.81, s * 0.62, 1.84, -0.9)
    k.rod(pipe, vec(s * 0.4, 0.28, -0.12), vec(s * 0.39, 1.45, -0.75), 0.285, 9, 0.229)
    base.rod(plate, point(s * 0.98, 0.83, 7.17), point(s * 0.69, 1.15, 6.1), 0.19, 7)
    k.rod(plate, vec(s * 0.64, 0.1, 0.95), vec(s * 0.49, 0, 0), 0.145, 7)
    k.rod(plate, vec(s * 0.49, 0, 0), vec(s * 0.34, 1.97, -1.04), 0.34, 5, 0.22)
    k.rod(pipe, vec(s * 0.64, 0.1, 0.95), vec(s * 0.44, 1.59, -0.83), 0.11)
  }
  base.rod(looks.dark, point(-1, 1.15, 6.1), point(1, 1.15, 6.1), 0.42, 12)
  k.box(plate, 1.26, 0.63, 1.02, 0, 1.85, -0.88)
  k.box(charcoal, 1.27, 0.1, 1.06, 0, 1.61, -0.88)
  k.box(rail, 0.83, 0.18, 0.3, 0, 2.21, -0.66)
  k.box(charcoal, 0.81, 0.33, 0.046, 0, 1.87, -0.36)
  for (let j = -2; j < 3; j++) {
    k.box(rail, 0.082, 0.315, 0.016, j * 0.144, 1.87, -0.33, 0, 0, -0.39)
    for (const y of [1.68, 2.07]) k.rod(looks.steel, vec(j * 0.268, y, -0.38), vec(j * 0.268, y, -0.31), 0.031)
  }
  for (const d of [0.06, 0.42]) base.add(plate, new T.BoxGeometry(2.54, 0.054, 3.48), at.clone().multiply(put(0, deck + d, 7.59)))
  const pivot = new T.Group()
  pivot.position.copy(point(0, 1.15, 6.1))
  pivot.rotation.order = 'YXZ'; pivot.rotation.y = a; pivot.add(k.mesh(ship)); root.add(pivot)
  return pivot
}

function facilities(k: Kit) {
  // Pump houses, pad access and exposed service channels. The arrangement is
  // simplified, based on the far shore in the tower-camera launch photographs.
  for (const s of [-1,1]) {
    for (let j = 0; j < 3; ++j) {
      const x = (57 + j*16)*s, z = (j === 0 ? -61 : -52)*s
      k.box(looks.concrete,13,4.4,17.5,x,-12.46,z)
      k.box(plate,13.6,.29,18,x,-10.14,z)
      k.box(looks.white,11,.42,14,x,-9.85,z)
      k.box(looks.steel,3.8,.78,3.4,x-1,-9.39,z-2)
      for (const g of [-1,1]) k.box(charcoal,2.1,2.95,.12,x+3*g,-13,z+8.77)
    }
    for (let j = 0; j < 4; ++j) {
      const z = 26*s+j*.77
      k.rod(j%2 ? looks.white : pipe,vec(-94,-13.86,z),vec(-15,-13.86,z),.23,7)
      k.rod(plate,vec(-94,-13.86,z),vec(-94,-13.86,z+65*s),.25,7)
    }
    for (let j = 0; j < 8; ++j) {
      k.box(looks.concrete, .86,1.04,4.13,-88+9.37*j,-14.28,26*s+1.26)
      k.box(rust, 1.33,.71,.82, s*(48+j*5.82),-14.34,38*s)
    }
  }
  // Reservoirs, transfer pipes and blockhouses give the eye a ground scale.
  for (const s of [-1, 1]) {
    const x = s * 182, z = s * 137
    k.add(looks.white, new T.SphereGeometry(10.8, 24, 14), put(x, -0.4, z))
    k.turned(plate, [[9, -14.7], [9, -5]], 20, put(x, 0, z))
    k.add(pipe, new T.TorusGeometry(10.82, 0.11, 4, 28), put(x, -0.4, z, Math.PI / 2))
    k.rod(plate, vec(x, 10, z), vec(x, 14, z), 0.25)
    for (let i = 0; i < 4; i++) {
      const dx = x + s * (20 + i * 9)
      k.box(looks.concrete, 7, 5.8, 22, dx, -11.83, z)
      k.box(plate, 7.4, 0.47, 22.5, dx, -8.73, z)
      k.rod(looks.white, vec(dx, -9, z + 5), vec(dx, -3, z + 5), 1.43, 10)
      k.rod(pipe, vec(39 + i, -13.23, 12), vec(39 + i, -13.23, z), 0.39)
      k.rod(pipe, vec(39 + i, -13.23, z), vec(x, -13.23, z + i), 0.39)
    }
    for (let j = 0; j < 4; j++) {
      const px = 142 * s, pz = j * 62 - 99
      k.rod(plate, vec(px, -15, pz), vec(px, 7, pz), 0.32, 5, 0.13)
      k.box(pipe, 1.86, 0.74, 0.7, px, 6.9, pz)
    }
  }
}

export function buildPad(ship: T.Material, light: boolean) {
  const root = new T.Group(), base = new Kit()
  platform(base, !light)
  const water = deluge(deck, light)
  root.add(water.mesh)
  tower(base, !light)
  const clamps = [0, 1, 2, 3].map(i => holdDown(ship, base, root, i * Math.PI / 2))
  root.add(base.mesh(ship))
  const distant = new Kit()
  facilities(distant)
  const shore = distant.mesh(ship); shore.castShadow = false; root.add(shore)
  const floors = new T.InstancedMesh(towerLevel(!light).mesh(ship).geometry, ship, 18)
  for (let i = 0; i < 18; i++) floors.setMatrixAt(i, put(cx, deck + level * i, 0))
  floors.castShadow = floors.receiveShadow = true; root.add(floors)
  const arms = [13.6, 23.4, 43.5, 47, 60.8, 66.6, 79.4, 89, 97.6].map((y, i) => swingArm(ship, root, y, i))
  const start = [-23, -16, -14, release, release, release, release, release, -30]
  return {
    root,
    at(t: number) {
      water.at(t)
      arms.forEach((arm, i) => { arm.rotation.y = ease(start[i], start[i] + 2.1 + 0.18 * i, t) * (i === 8 ? 1.46 : -1.65) })
      clamps.forEach(arm => { arm.rotation.x = ease(release, release + 0.52, t) * 1.45 })
    },
    dispose() {
      water.dispose()
      floors.dispose()
      root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() })
    },
  }
}
