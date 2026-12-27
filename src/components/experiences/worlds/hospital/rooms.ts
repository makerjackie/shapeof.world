import * as T from 'three'
import {
  Parts, Graphics, Pools, place, screen, panel, clockFace, plant, texture,
  ink, ivory, steel, rail, porcelain, teal, charcoal, oak, signal, blue,
  type Tint, X,
} from './geometry'
import { FLOOR as H, CT_X, CT_Z, LAB_X, PHARMACY_X, TAU } from './model'

import { clinicalFloor, wallFrames, capsuleBadge } from './finishes'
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

/** The tracking window opens only in front of the carrier. Evaluate the
 * silhouette at the depth of the tube, so an orbit, pan or narrow viewport
 * cannot displace the aperture. The far wall and the glass riser stay intact. */
function cutRiser(meshes: T.Object3D[]) {
  const port = new T.Vector4()
  const center = new T.Vector3()
  for (const obj of meshes) {
    if (!(obj instanceof T.Mesh) || obj.name === 'glass') continue
    const mat: T.Material = obj.material
    mat.onBeforeCompile = shader => {
      shader.uniforms.riser = { value: port }
      shader.vertexShader = 'varying vec3 riserView;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', '#include <project_vertex>\nriserView = mvPosition.xyz;',
      )
      shader.fragmentShader = 'varying vec3 riserView; uniform vec4 riser;\n' + shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        [
          '#include <clipping_planes_fragment>',
          'float cutRim = 0.;',
          'if (riser.w > 0. && riserView.z > riser.z - 0.035) {',
          '  vec2 screen = riserView.xy * riser.z / min(-0.001, riserView.z);',
          '  float gap = length(screen - riser.xy) - riser.w;',
          '  if (gap < 0.) discard;',
          '  cutRim = 1. - smoothstep(0., 0.018, gap);',
          '}',
        ].join('\n'),
      ).replace('#include <dithering_fragment>', [
        '#include <dithering_fragment>',
        'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1., .72, .56), cutRim);',
      ].join('\n'))
    }
    mat.customProgramCacheKey = () => 'hospital-carrier-cut'
  }
  return (camera: T.Camera, pod: T.Vector3, radius: number) => {
    center.copy(pod).applyMatrix4(camera.matrixWorldInverse)
    port.set(center.x, center.y, center.z, center.z < 0 ? radius : 0)
  }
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
  let report: ReturnType<typeof screen> | undefined
  const vital = (x: number, y: number, z: number) => {
    monitor(b, x, y, z)
    screens.push(screen(root, x - .026, y, z + .111, .587, .379, c => paintMonitor(c, 0)))
  }
  const fascia = new Parts()
  const signs = new Graphics()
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
    ? [[-14.95, -5.18, '#e5d4bf'], [-5.18, 4.25, '#e9dfce'], [4.25, 12.65, '#d3e0d7']] as const
    : floor === 1
    ? [[-14.95, -4.64, '#cee1e0'], [-4.64, 3.22, '#d7dfd7'], [3.22, 12.65, '#a9cacf']] as const
    : [[-14.95, -4.64, '#83b4ae'], [-4.64, 3.22, '#e6dacc'], [3.22, 12.65, '#e7d9bd']] as const
  const floorMesh = clinicalFloor(root, floor, zones)
  for (const [start, end, col] of zones) {
    const mid = (start + end) / 2
    b.box(col, mid, -.019, -.935, end - start, .038, 7.69)
    b.box(col, mid, .595, -4.713, end - start - .063, 1.125, .048)
    b.box('#789498', mid, .093, -4.66, end - start, .17, .056)
    for (const d of [-2.92, 1.25]) {
      b.box('#d4e5e5', mid, 3.725, d, end - start - 1.02, .103, .39)
      b.box('#deffff', mid, 3.661, d, end - start - 1.18, .036, .293, 'lamp')
      lights.add(mid, 3.61, d, end - start, .675, '#a3e8ec', false)
    }
    for (const x of [start + .17, end - .17]) {
      b.box('#b3cace', x, 1.92, -4.636, .312, 3.842, .296)
    }
    lights.add(mid, .01, -.6, end - start + 1.8, 6.4, floor === 0 ? '#ffdaa2' : '#94d0ef')
  }

  b.box('#d6dfdf', 0, -.019, 3.765, 30.2, .038, 1.71)
  for (const z of [2.854, 2.924, 4.427]) b.box(floor === 2 ? '#ae7951' : teal, -1.19, .004, z, 27.608, .005, .03)
  b.box(rail, 0, -.065, 4.707, 30.6, .108, .166, 'alloy')
  b.box('#cddfdf', 0, -.186, 4.775, 30.625, .2, .102)
  b.box('#bef4f4', 0, -.292, 4.787, 30.561, .031, .072, 'lamp')
  b.box(ink, 0, -.359, 4.709, 30.64, .079, .2, 'alloy')
  for (let j = -14; j < 15; j += 2) b.box(rail, j, -.184, 4.831, .012, .18, .01)
  // A narrow slab above each open room. Hidden on the focused floor only.
  fascia.box('#d2e0dc', -1.321, 3.879, -.22, 27.998, .153, 9.784)
  fascia.box('#d2e0dc', 13.994, 3.879, -2.524, 2.609, .153, 5.372)
  fascia.box('#d2e0dc', 13.994, 3.879, 3.619, 2.609, .153, 2.226)
  fascia.box('#bfced2', 0, 3.714, 4.47, 30.49, .35, .443)
  fascia.box('#e3fbf5', 0, 3.543, 4.673, 30.16, .039, .068, 'lamp')
  for (const x of [-14.92, -4.9, 3.829, 12.573, 15]) {
    fascia.box('#e1ece6', x, 1.86, 4.5, .206, 3.726, .237)
    fascia.box('#728887', x, .24, 4.518, .238, .47, .253, 'alloy')
  }
  const names = [
    [words('采血区', 'SAMPLES'), words('门诊大厅', 'OUTPATIENTS'), words('药房', 'PHARMACY')],
    [words('检验科', 'LABORATORY'), words('候检区', 'WAITING'), words('CT 室', 'CT SCAN')],
    [words('手术室', 'OPERATING'), words('护士站', 'NURSES'), words('住院病房', 'WARD')],
  ][floor]
  const colors = [['#bd694d', '#237678', '#307572'], ['#297a89', '#507489', '#305e7e'], ['#287376', '#ae7342', '#985e37']][floor]
  for (let i = 0; i < 3; i++) {
    const x = [-10.03, -.54, 8][i]
    const sw = chinese ? 3.18 : 4.18
    fascia.soft(colors[i], x, 3.652, 4.736, sw, .687, .123, .051)
    signs.label(names[i], x + .105, 3.651, 4.802, sw - .624, .519)
    fascia.box('#e1fcf3', x - sw * .45, 3.661, 4.803, .042, .343, .01, 'lamp')
  }
  const ceiling = fascia.finish(root)
  signs.finish(ceiling)
  for (const x of [-4.67, 3.94]) partition(b, x, 6.305, true)

  if (floor === 0) {
    // Phlebotomy and pneumatic carrier dock.
    door(b, -13.703, -4.539)
    cupboard(b, -9, -4.295, 9, true)
    counter(b, -9.027, -.04, 6.384, '#b47855')
    shadow(-9.027, -.04, 9.321, 2.65)
    for (let i = 0; i < 3; i++) {
      const x = -11.077 + 2.017 * i
      stool(b, x, 1.024)
      stool(b, x, -.992)
      b.soft('#709caa', x, 1.029, .259, .546, .105, .243, .051)
      terminal(b, x + .476, .97, -.162, Math.PI - .14, .86)
      b.box('#dce5dd', x - .392, 1.013, -.125, .338, .064, .207)
      for (let j = 0; j < 6; j++) {
        b.cyl('#5a4851', x - .5 + .044 * j, 1.069, -.143, .016, .114, 'enamel', undefined, 8)
        b.cyl(j % 2 ? '#ae8da9' : '#fa9761', x - .5 + .044 * j, 1.131, -.143, .019, .019, 'enamel', undefined, 8)
      }
      badge('0' + (i + 1), x, .653, .431, .654, '#506c71')
    }
    // The enlarged tube rests in a small rubber-lined sample socket.
    b.cyl(rail, -10.339, .975, .325, .064, .01, 'alloy', undefined, 36)
    b.cyl(steel, -10.339, .986, .325, .052, .013, 'alloy', undefined, 36)
    b.cyl(ink, -10.339, .994, .325, .043, .004, 'matte', undefined, 36)
    b.loop(steel, -10.339, 1.003, .325, .031, .01, 'alloy', X)
    capsuleBadge(b, -13.359, .161, .46)
    wallFrames(b, -12.304, 1.805, -4.597, '#528d9f', 1)
    b.soft('#cddfdf', -13.363, .742, .02, .953, 1.461, .87, .084)
    b.box(rail, -13.363, 1.215, .466, .807, .377, .056)
    b.box(signal, -13.552, 1.22, .498, .171, .055, .021, 'lamp')
    b.cyl(rail, -13.362, .661, .442, .319, .06, 'alloy', X, 38)
    b.cyl(ink, -13.362, .661, .476, .263, .031, 'matte', X, 38)
    b.loop('#7cdbd1', -13.362, .661, .5, .242, .013, 'lamp')
    b.soft(steel, -13.362, .352, .56, .572, .049, .278, .023, 'alloy')
    b.box(steel, -13.362, 2.586, -.058, .165, 2.594, .1, 'alloy')
    b.soft(rail, -13.363, .065, .02, 1.009, .127, .92, .033, 'alloy')
    b.cyl(steel, -13.363, 1.535, .21, .221, .141, 'alloy')
    b.cyl('#78bace', -13.363, (1.56 + H) / 2, .21, .219, H - 1.56, 'glass')
    for (const yy of [1.646, 2.917, 3.751]) b.cyl(rail, -13.363, yy, .21, .23, .065, 'alloy')
    // Waiting and front desk.
    door(b, -3.301, -4.545, 1.297, '#a9bdc5')
    plant(b, -4.054, 0, -.059, 1.27)
    plant(b, .37, 0, -3.247, 1.3)
    counter(b, -1.358, -2.283, 3.68, teal, 1.064)
    terminal(b, -2.21, 1.064, -2.236, Math.PI, 1.113)
    b.cross(ivory, -1.412, .607, -1.805, .388, .063)
    b.box(oak, -1.24, 2.325, -4.567, 2.439, 2.85, .08)
    badge(words('门 诊', 'CLINIC'), -1.219, 2.313, -4.462, 1.86)
    seats(b, -1.747, .363, 5)
    shadow(-1.747, .363, 5.94, 1.352)
    // A17 returns to a clinician with the verified result.
    partition(b, .566, 5.608, true)
    cupboard(b, 2.176, -4.289, 4, false)
    wallFrames(b, 3.052, 2.131, -4.597, teal, 2)
    const clock = panel(root, texture(256, 256, clockFace), 1.934, 2.479, -4.574, .639, .639)
    clock.renderOrder = 1
    counter(b, 2.456, -.167, 2.294, '#be9675', .782)
    terminal(b, 1.886, .782, -.169, 0, 1.415, true)
    report = screen(root, 1.886, 1.238, -.103, .776, .459, c => paintReport(c, false))
    stool(b, 2.839, -1.187, .507)
    b.box(blue, 2.839, .804, -1.391, .468, .631, .053)
    shadow(2.363, -.167, 3.38, 2.081)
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
    b.cyl('#6eafbf', -13.363, .62, .21, .22, 1.235, 'glass')
    b.cyl(rail, -13.363, .094, .21, .245, .14, 'alloy')
    b.soft(ivory, -13.27, .529, .201, .71, .938, .794, .059)
    b.soft(rail, -13.27, .069, .201, .788, .131, .832, .042, 'alloy')
    b.box(steel, -13.36, .616, -.162, .45, 1.223, .11, 'alloy')
    for (let k = 0; k < 2; k++) b.loop(rail, -13.363, .989 + k * .197, .21, .207, .028, 'alloy', X, 36)
    b.cyl(rail, -13.263, .394, .61, .197, .074, 'alloy', X, 24)
    b.cyl(ink, -13.263, .394, .647, .161, .021, 'matte', X, 24)
    b.loop('#5dccc5', -13.263, .394, .66, .147, .01, 'lamp')
    b.box(steel, -13.263, .213, .69, .384, .033, .27, 'alloy')
    b.box('#263e4d', -13.22, .748, .604, .52, .218, .015)
    b.box(signal, -13.235, .759, .616, .256, .019, .012, 'lamp')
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
    lights.add(CT_X, 1.815, -4.455, 7.011, 4.461, '#70ecfe', false)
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
    lights.add(x, .018, z, 5.42, 5.935, '#abfaff')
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
  const track = floor === 1 ? cutRiser([floorMesh, ...fixtures.children]) : undefined
  let tick = -1, delivered = false
  return {
    root, ceiling, track,
    update(t: number, ready: boolean, local: boolean) {
      for (const obj of opaque) obj.castShadow = local
      if (report && ready !== delivered) {
        delivered = ready; paintReport(report.ctx, ready); report.tex.needsUpdate = true
      }
      if (screens.length && tick !== Math.floor(t * 18)) {
        tick = Math.floor(t * 18)
        for (let i = 0; i < screens.length; i++) {
          paintMonitor(screens[i].ctx, t + .146 * i); screens[i].tex.needsUpdate = true
        }
      }
    },
  }
}

function paintReport(c: CanvasRenderingContext2D, ready: boolean) {
  c.fillStyle = '#0c2636'; c.fillRect(0, 0, 512, 320)
  c.fillStyle = ready ? '#6ce9c9' : '#fac48b'
  c.fillRect(0, 0, 512, 13)
  c.font = '600 78px Helvetica, sans-serif'; c.fillText('A17', 36, 109)
  c.strokeStyle = c.fillStyle; c.lineWidth = 11
  c.beginPath(); c.arc(427, 76, 47, 0, TAU); c.stroke()
  c.beginPath()
  if (ready) {
    c.moveTo(400, 75); c.lineTo(422, 95); c.lineTo(455, 58)
  } else { c.moveTo(426, 46); c.lineTo(426, 77); c.lineTo(449, 84) }
  c.stroke()
  for (let i = 0; i < 5; i++) {
    c.fillStyle = '#567785'; c.fillRect(34, 146 + i * 31, 113, 10)
    c.fillStyle = ready ? '#bcddd9' : '#214153'
    c.fillRect(170, 146 + i * 31, [164, 249, 97, 224, 185][i], 10)
  }
}
