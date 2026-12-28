import * as T from 'three'
import {
  Parts, Graphics, Pools, place, screen, panel, clockFace, plant, texture,
  ink, ivory, steel, rail, porcelain, teal, charcoal, oak, signal, blue,
  type Tint, X,
} from './geometry'
import { FLOOR as H, CT_X, CT_Z, LAB_X, PHARMACY_X, TAU } from './model'

import { clinicalFloor, wallFrames } from './finishes'
import { paintMonitor, standBy } from './monitor'
import { stand, bed, monitor, surgicalLight, theatreTable, theatreCart, bedsideCabinet } from './ward'

function counter(b: Parts, x: number, z: number, w: number, front = teal, h = .97) {
  b.box(rail, x, .045, z, w - .15, .09, .72, 'alloy')
  b.soft(ivory, x, h / 2, z, w, h - .14, .84, .07)
  b.box(front, x, h * .57, z + .423, w - .13, h * .54, .025)
  b.box(steel, x, h * .85, z + .44, w - .15, .019, .02, 'alloy')
  for (let j = -w / 2 + .2; j < w / 2 - .1; j += .118) {
    b.box(front, x + j, h * .56, z + .446, .046, h * .51, .033)
  }
  b.soft(porcelain, x, h - .03, z, w + .06, .06, .99, .028)
  b.box('#ffeab9', x, h - .076, z + .45, w - .09, .018, .019, 'lamp')
}

function cupboard(b: Parts, x: number, z: number, modules: number, tall: boolean) {
  const w = modules * .65
  b.box(rail, x, .06, z, w - .03, .12, .57)
  b.box('#a3a29b', x, .49, z, w, .84, .62)
  b.box(porcelain, x, .93, z, w + .04, .055, .7)
  for (let i = 0; i < modules; i++) {
    const xx = x - w / 2 + i * .65 + .325
    for (let k = 0; k < 3; k++) {
      b.box(i % 3 === 0 ? '#c6dbd5' : ivory, xx, .24 + k * .267, z + .312, .633, .256, .03)
      b.box(rail, xx, .31 + k * .267, z + .34, .19, .023, .021, 'alloy')
    }
    if (tall) {
      b.box(i % 4 === 0 ? '#c3d9d6' : '#dfeaec', xx, 2.11, z - .1, .64, .91, .46)
      b.box(steel, xx + (i % 2 ? -.25 : .25), 1.84, z + .15, .025, .2, .04, 'alloy')
      b.box('#f5f6dd', xx, 1.645, z + .09, .635, .023, .03, 'lamp')
    }
    if (i % 2 === 1) {
      for (let j = 0; j < 4; j++) {
        const height = .1 + (j % 3) * .023
        b.cyl(j % 2 ? '#d5e6df' : '#74b6bd', xx + j * .09, .96 + height / 2, z, .04, height)
        b.cyl(ivory, xx + j * .09, .965 + height, z, .03, .02)
      }
    }
  }
}

export function seats(b: Parts, x: number, z: number, n: number, angle = 0, c = '#3c99a5') {
  const width = n * .648
  b.at(x, 0, z, angle)
  b.bar(rail, [-width / 2, .36, 0], [width / 2, .36, 0], .039)
  for (const side of [-1, 1]) {
    const xx = side * (width / 2 - .14)
    b.box(steel, xx, .03, 0, .085, .05, .52, 'alloy')
    b.box(steel, xx, .2, 0, .07, .34, .08, 'alloy')
  }
  for (let i = 0; i < n; i++) {
    const xx = (i - (n - 1) * .5) * .648
    const col = i % 4 === 1 ? '#7fb6b6' : c
    b.soft(col, xx, .43, .005, .56, .075, .51, .037)
    b.soft(col, xx, .694, -.25, .56, .496, .07, .034, 'enamel', [-.145, 0, 0])
    b.box(steel, xx, .645, -.299, .41, .32, .026, 'alloy', [-.145, 0, 0])
    b.bar(steel, [xx - .3, .345, -.14], [xx - .3, .642, -.17], .018)
    b.box(rail, xx - .3, .65, 0, .046, .036, .395)
  }
  b.back()
}

function stool(b: Parts, x: number, z: number, height = .5) {
  b.cyl(steel, x, height * .5, z, .04, height, 'alloy')
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5, xx = x + .257 * Math.cos(a), zz = z + .257 * Math.sin(a)
    b.bar(rail, [x, .13, z], [xx, .082, zz], .022)
    b.cyl(charcoal, xx, .044, zz, .044, .03, 'matte', X, 9)
  }
  b.cyl('#407889', x, height - .04, z, .235, .085, 'enamel', undefined, 24)
}

function terminal(b: Parts, x: number, y: number, z: number, angle = 0, scale = 1, blank = false) {
  b.at(x, y, z, angle, scale)
  b.box(steel, 0, .019, 0, .26, .03, .19, 'alloy')
  b.box(rail, 0, .14, -.04, .075, .27, .04, 'alloy')
  b.soft(charcoal, 0, .322, 0, .589, .375, .063, .023)
  b.box('#07192c', 0, .322, .034, .556, .337, .007, 'matte')
  b.box('#59d2ad', .25, .143, .033, .008, .006, .006, 'lamp')
  if (!blank) {
    b.box('#62dcca', -.208, .4, .039, .1, .143, .006, 'lamp')
    for (let i = 0; i < 6; i++) {
      const w = [.34, .31, .15, .27, .33, .23][i]
      b.box(i % 3 ? '#80aeb7' : '#e0f2ed', -.125 + w / 2, .45 - i * .046, .04, w, .013, .004, 'lamp')
    }
  }
  b.box(rail, 0, .011, .22, .363, .022, .121)
  for (let i = 0; i < 5; i++) b.box(steel, 0, .024, .17 + i * .023, .35, .013, .014)
  b.ball(rail, .24, .017, .21, .053, .035, .084, 'matte')
  b.back()
}

function door(b: Parts, x: number, z: number, w = 1.24, c: Tint = '#a6c9c2') {
  b.box(rail, x, 1.22, z, w + .13, 2.44, .105, 'alloy')
  b.box(c, x, 1.19, z + .055, w, 2.38, .08)
  b.box(rail, x, 1.57, z + .101, w * .49, .68, .018)
  b.box('#486e79', x, 1.57, z + .115, w * .46, .633, .019, 'alloy')
  b.box(steel, x, .284, z + .105, w - .092, .39, .015, 'alloy')
  b.box(steel, x - w * .36, 1.067, z + .116, .085, .18, .017, 'alloy')
  b.box(rail, x - w * .311, 1.054, z + .159, .16, .03, .03, 'alloy')
}

function partition(b: Parts, x: number, d = 5.6, glass = false) {
  const z = -4.69 + d / 2
  b.box('#a0bfc2', x, 1.89, z, .17, 3.78, d, glass ? 'glass' : 'enamel')
  b.box(steel, x, .083, z, .22, .166, d + .035, 'alloy')
  b.box(rail, x, 1.9, z + d / 2, .207, 3.79, .042, 'alloy')
  b.box(steel, x, 1.13, z, .24, .09, d, 'alloy')
  if (glass) for (let k = 0; k < 2; k++) b.box(ivory, x, 1.51 + k * .08, z, .18, .052, d)
}

export function createRoom(floor: number, chinese: boolean) {
  const root = new T.Group()
  root.position.y = H * floor
  const b = new Parts(), graphics = new Graphics(), shadows = new Pools(), lights = new Pools()
  const words = (zh: string, en: string) => chinese ? zh : en
  const shadow = (x: number, z: number, w: number, d: number) => shadows.add(x, .015, z, w, d, '#07192b')
  const badge = (text: string, x: number, y: number, z: number, w: number, col = teal) => {
    b.box(col, x, y, z, w, .42, .062)
    graphics.label(text, x, y, z + .034, w * .93, .365, '#f2fff8')
  }
  const screens: ReturnType<typeof screen>[] = []
  const vital = (x: number, y: number, z: number) => {
    monitor(b, x, y, z)
    screens.push(screen(root, x - .026, y, z + .111, .587, .379, c => paintMonitor(c, 0)))
  }
  // The missing wall is the public side. The back wall, corridor and side glazing
  // stay in place, so a close-up still lives inside the hospital.
  b.box('#95a8af', -1.321, -.205, -.25, 27.958, .332, 9.96)
  b.box('#95a8af', 13.994, -.205, -2.524, 2.609, .332, 5.372)
  b.box('#95a8af', 13.994, -.205, 3.619, 2.609, .332, 2.226)
  b.box('#97b5bf', 0, 1.947, -4.92, 30.4, 3.9, .23)
  b.box(ivory, 0, 2.541, -4.766, 30.14, 2.59, .109)
  b.box(rail, 0, .075, -4.755, 30.18, .141, .09, 'alloy')
  b.box(steel, 0, 1.198, -4.742, 30.17, .072, .114, 'alloy')
  for (const side of [-1, 1]) {
    const x = 15.081 * side
    b.box('#558d9c', x, 1.91, -.38, .123, 3.82, 9.25, 'window')
    for (let k = 0; k < 8; k++) {
      b.box(steel, x, 1.936, -4.69 + k * 1.247, .196, 3.873, .089, 'alloy')
    }
    for (const level of [.114, 1.075, 3.42, 3.81]) b.box(rail, x, level, -.238, .188, .077, 9.463)
    // Slender vertical shading fins clipped to the facade.
    for (let j = 0; j < 15; j++) {
      b.box('#afc9c8', x + .143 * side, 1.929, -4.316 + .559 * j, .262, 3.807, .043, 'alloy', [0, .418, 0])
    }
  }

  const zones = floor === 0
    ? [[-14.95, -5.18, '#dcd8ce'], [-5.18, 4.25, '#dcd8ce'], [4.25, 12.65, '#d6d5cc']] as const
    : floor === 1
    ? [[-14.95, -4.64, '#d3d8d7'], [-4.64, 3.22, '#d7d8d2'], [3.22, 12.65, '#c3cbcc']] as const
    : [[-14.95, -4.64, '#a9b9b4'], [-4.64, 3.22, '#ddd8cd'], [3.22, 12.65, '#dfd6c2']] as const
  clinicalFloor(root, floor, zones)
  for (const [start, end, col] of zones) {
    const mid = (start + end) / 2
    b.box(col, mid, -.019, -.935, end - start, .038, 7.69)
    b.box(col, mid, .595, -4.713, end - start - .063, 1.125, .048)
    b.box('#789498', mid, .093, -4.66, end - start, .17, .056)
    for (const d of [-2.92, 1.25]) {
      b.box('#d4e5e5', mid, 3.725, d, end - start - 1.02, .103, .39)
      b.box('#deffff', mid, 3.661, d, end - start - 1.18, .036, .293, 'lamp')
      lights.add(mid, 3.61, d, end - start, .675, '#e6eeec', false)
    }
    for (const x of [start + .17, end - .17]) {
      b.box('#b3cace', x, 1.92, -4.636, .312, 3.842, .296)
    }
    lights.add(mid, .01, -.6, end - start + 1.8, 6.4, floor === 1 ? '#d6e2e4' : '#f0dcb8')
  }

  b.box('#d6dfdf', 0, -.019, 3.765, 30.2, .038, 1.71)
  for (const z of [2.854, 2.924, 4.427]) b.box(floor === 2 ? '#ae7951' : teal, -1.19, .004, z, 27.608, .005, .03)
  b.box(rail, 0, -.065, 4.707, 30.6, .108, .166, 'alloy')
  b.box('#cddfdf', 0, -.186, 4.775, 30.625, .2, .102)
  b.box('#bef4f4', 0, -.292, 4.787, 30.561, .031, .072, 'lamp')
  b.box(ink, 0, -.359, 4.709, 30.64, .079, .2, 'alloy')
  for (let j = -14; j < 15; j += 2) b.box(rail, j, -.184, 4.831, .012, .18, .01)
  for (const x of [-4.67, 3.94]) partition(b, x, 6.305, true)

  if (floor === 0) {
    // Outpatient pharmacy.
    b.box('#adc7bd', 8.309, 1.935, -4.489, 8.125, 3.796, .135)
    b.cross('#f6fff9', 8.188, 2.961, -4.344, .653, .106)
    shadow(PHARMACY_X, -1.548, 11, 3.647)
    shadow(PHARMACY_X + 1.298, .86, 6.98, 2.71)
    plant(b, 4.702, 0, 2.457, 1.032)
  }
  if (floor === 1) {
    cupboard(b, -9.199, -4.244, 10, false)
    b.box('#439197', -9.236, 2.187, -4.622, 7.995, 1.55, .062)
    for (let i = 0; i < 9; i++) b.box('#c9e8e3', -13.026 + .932 * i, 2.226, -4.59, .821, 1.179, .12, 'glass')
    stool(b, LAB_X + 2.768, 1.39, .478)
    shadow(LAB_X, .221, 10.873, 4.065)
    door(b, -2.921, -4.56, 1.405)
    wallFrames(b, -.767, 1.991, -4.597, '#5a8295', 3)
    seats(b, -1.832, .19, 6)
    seats(b, -1.832, -1.133, 6)
    shadow(-1.82, -.475, 6.671, 3.291)
    plant(b, -3.975, 0, -2.286, 1.493)
    partition(b, 1.152, 6.43, true)
    counter(b, 2.49, -.948, 2.188, rail, .854)
    for (const x of [2.013, 2.932]) terminal(b, x, .854, -.898, .06, 1.248)
    stool(b, 2.3, -.056)
    // A lead-glass observation panel separates the scanner and console.
    b.box('#708b9f', 4.147, 1.888, -1.707, .096, 3.769, 5.97)
    b.box('#29495c', 4.208, 1.791, -1.416, .082, 1.205, 2.809, 'alloy')
    b.box('#79d6df', 4.263, 1.8, -1.402, .05, 1.11, 2.711, 'window')
    b.box('#93bdc8', CT_X + .654, 2.131, -4.566, 7.926, 3.1, .143)
    for (let i = 0; i < 7; i++) b.box('#6e969f', 4.746 + i * 1.239, 2.131, -4.487, .016, 3.097, .022)
    door(b, 11.363, -4.411, 1.317, '#ccdadd')
    b.box('#ffaf6a', 11.378, 2.577, -4.312, .42, .103, .042, 'lamp')
    shadow(CT_X, CT_Z, 5.37, 3.871)
    shadow(CT_X, CT_Z + 1.697, 2.19, 5.163)
    lights.add(CT_X, 1.815, -4.455, 7.011, 4.461, '#dbe6e6', false)
  }
  if (floor === 2) {
    // Operating theatre with two offset lamp heads, table, monitor and anaesthesia cart.
    b.box('#69aca9', -9.977, 1.894, -4.509, 9.523, 3.757, .16)
    for (let i = 0; i < 6; i++) b.box('#548381', -13.815 + i * 1.57, 1.864, -4.419, .02, 3.671, .018)
    cupboard(b, -8.968, -3.934, 8, false)
    door(b, -13.429, -4.301, 1.723, '#74b9b4')
    const x = -9.475, z = -.535
    theatreTable(b, x, z)
    for (const side of [-1, 1]) {
      surgicalLight(b, x + side * .539, 2.429 + .112 * side, z + side * .287, side)
    }
    shadow(x, z, 3.2, 4.29)
    theatreCart(b, x - 2.16, z - .437)
    // The empty theatre is being set up. Its monitor has no patient connected.
    monitor(b, x - 2.157, 1.65, z - .352)
    screen(root, x - 2.183, 1.65, z - .241, .587, .379, c => standBy(c, chinese))
    stand(b, x + 1.64, z - .413, 2.04, false)
    lights.add(x, .018, z, 5.42, 5.935, '#eef4ee')
    // Nursing station. Slatted wall, terminal, supplies.
    cupboard(b, -.611, -4.202, 10, true)
    counter(b, -.446, .172, 6.422, oak)
    b.cross('#f3f5e8', -.42, .575, .657, .338, .051)
    terminal(b, -1.913, .97, .193, Math.PI + .235, 1.105)
    terminal(b, 1.076, .97, .128, Math.PI - .092, 1.154)
    plant(b, -3.922, 0, .137, 1.27)
    shadow(-.446, .172, 8.639, 2.971)
    for (const side of [-1, 1]) {
      const x = 8.27 + side * 1.921
      b.box('#ceac86', x, 1.537, -4.546, 3.54, 3.017, .264)
      for (let j = 0; j < 8; j++) b.box('#b79168', x - 1.509 + j * .43, 1.53, -4.401, .018, 3.016, .028)
      b.box('#fff1bc', x, 2.797, -4.373, 2.895, .101, .048, 'lamp')
      b.box(ivory, x, 1.454, -4.347, 3.173, .37, .173)
      for (let j = 0; j < 7; j++) b.cyl([steel, blue, '#e1a657'][j % 3], x - 1.171 + j * .361, 1.411, -4.245, .058, .052, 'alloy', X, 10)
      badge(side < 0 ? '08' : '09', x, 2.151, -4.337, .836, '#98653b')
      bed(b, x, -.753, side < 0 ? '#72aaba' : '#7bc2af', side < 0)
      shadow(x, -.713, 3.235, 4.376)
      stand(b, x + .996, -.418, 2.228)
      bedsideCabinet(b, x - 1.196, -1.68)
      vital(x - 1.185, 1.58, -1.623)
    }
    for (let j = 0; j < 7; j++) b.cyl(j % 2 ? '#d6e1d8' : '#aacbc6', 8.185 + .032 * (j % 2), 1.979, -2.899 + .111 * j, .077, 3.137, 'enamel', undefined, 8)
    b.bar(steel, [8.181, 3.619, -3.738], [8.181, 3.619, .723], .025)
    plant(b, 11.924, 0, -3.462, 1.381)
  }
  graphics.finish(root)
  const fixtures = b.finish(root)
  const opaque = fixtures.children.filter(m => m.name === 'enamel' || m.name === 'alloy' || m.name === 'matte')
  for (const obj of opaque) obj.receiveShadow = true
  lights.finish(root, false, .266)
  shadows.finish(root, true, .76)
  let tick = -1
  return {
    root,
    update(t: number) {
      if (screens.length && tick !== Math.floor(t * 18)) {
        tick = Math.floor(t * 18)
        for (let i = 0; i < screens.length; i++) {
          paintMonitor(screens[i].ctx, t + .146 * i); screens[i].tex.needsUpdate = true
        }
      }
    },
  }
}
