import * as T from 'three'
import {
  Parts, Pools, Graphics, X, place, texture,
  steel, ivory, teal, rail, charcoal, ink, porcelain, gold, whiteLight, signal,
} from './geometry'
import { FLOOR as H, TAU, smooth, randomSeed, mix } from './model'

function coolingTower(b: Parts, x: number, z: number, h: number) {
  b.box(rail, x, .123, z, 2.27, .243, 1.48, 'alloy')
  b.box('#98aaad', x, h / 2 + .221, z, 2.15, h, 1.39, 'alloy')
  for (const side of [-1, 1]) {
    b.box('#38535f', x, h / 2 + .221, z + side * .7, 1.931, h * .72, .022)
    for (let j = 0; j < 8; j++) {
      b.box(steel, x, h * (.19 + .087 * j) + .221, z + side * .73, 1.928, .031, .063, 'alloy')
    }
    const xx = x + side * .516
    b.cyl(ink, xx, h + .228, z, .446, .041, 'matte', undefined, 22)
    for (let j = 0; j < 3; j++) b.loop(steel, xx, h + .278, z, .171 + j * .149, .015, 'alloy', X, 22)
    for (let j = 0; j < 6; j++) b.box(rail, xx, h + .284, z, .893, .013, .017, 'alloy', [0, j * Math.PI / 6, 0])
  }
}

function helicopter(b: Parts) {
  // Emergency helicopter on its rooftop stand. Nose points along +z.
  const c = '#ef6b36', glass = '#244455'
  b.at(0, .154, -.151, -.86, .86)
  for (const side of [-1, 1]) {
    b.bar(rail, [side * .784, .105, -1.356], [side * .784, .105, 1.754], .064)
    b.bar(rail, [side * .784, .105, 1.754], [side * .784, .237, 2.074], .064)
    for (const z of [-.856, 1.037]) b.bar(steel, [side * .784, .105, z], [side * .556, .879, z], .049)
  }
  b.ball(porcelain, 0, 1.189, .239, 1.963, 1.832, 4.006, 'enamel', undefined, 20)
  b.ball(c, 0, .872, .349, 1.918, 1.339, 3.98, 'enamel', undefined, 18)
  b.ball(glass, 0, 1.441, 1.159, 1.854, 1.284, 2.235, 'alloy', undefined, 18)
  b.ball(porcelain, 0, 1.815, -.328, 1.823, .8, 2.548, 'enamel', undefined, 16)
  b.bar(ivory, [0, 1.912, 1.651], [0, 1.366, 2.279], .045)
  b.bar(c, [0, 1.222, -1.001], [0, 1.854, -5.449], .565, 'enamel', 14, .246)
  b.bar(porcelain, [0, 1.865, -5.422], [0, 3.001, -5.926], .213, 'enamel', 9, .71)
  b.box(c, 0, 2.97, -5.902, .272, .132, .561)
  b.loop('#d34e26', 0, 2.187, -5.551, .465, .093, 'enamel', [0, Math.PI / 2, 0], 24)
  for (let i = 0; i < 4; i++) b.box(rail, .099, 2.189, -5.552, .031, .057, .771, 'alloy', [i * Math.PI / 4, 0, 0])
  b.box(ivory, 0, 1.783, -4.486, 2.43, .082, .439)
  for (const side of [-1, 1]) {
    b.soft(porcelain, side * .886, 1.217, -.179, .121, 1.154, 1.199, .041)
    b.soft(glass, side * .952, 1.521, -.162, .022, .46, .913, .011, 'alloy')
    for (const [h, d] of [[.419, .144], [.144, .415]]) b.box(teal, side * .957, .97, -.115, .027, h, d)
    b.bar(porcelain, [side * .91, 1.037, .586], [side * .721, 1.903, .596], .039)
    b.cyl(rail, side * .459, 2.006, -.754, .189, 1.034, 'alloy', X)
    b.cyl(ink, side * .459, 2.006, -1.282, .144, .013, 'matte', X)
  }
  b.cyl(steel, 0, 2.309, 0, .087, .575, 'alloy')
  b.cyl(rail, 0, 2.607, 0, .253, .098, 'alloy')
  for (let k = 0; k < 4; k++) {
    b.at(0, 2.596 + k * .009, 0, .399 + k * TAU / 4)
    b.box(ink, 0, 0, 2.551, .171, .052, 4.896, 'alloy')
    b.box('#ffbb4e', 0, 0, 4.843, .178, .059, .302)
    b.back()
  }
  b.back()
}

export function rooftop(chinese: boolean) {
  const roof = new T.Group()
  roof.position.y = H * 3
  const b = new Parts(), glows = new Pools(), shadows = new Pools(), letters = new Graphics()
  b.soft('#c0d2d4', 0, -.203, -.189, 30.72, .402, 10.063, .166)
  b.box('#667e8b', 0, -.004, -.2, 30.284, .031, 9.776)
  for (let i = -7; i < 8; i++) b.box('#536a74', 2 * i, .013, -.217, .012, .012, 9.41)
  for (const side of [-1, 1]) {
    b.box('#cbd4d1', 0, .162, side * 4.822 - .183, 30.619, .375, .146)
    b.box(steel, 0, .371, side * 4.822 - .183, 30.671, .053, .189, 'alloy')
    b.box('#cad9d9', side * 15.203, .146, -.185, .214, .349, 9.629)
    b.box('#a7dbe4', 0, -.308, side * 4.975 - .156, 30.166, .047, .094, 'lamp')
  }
  b.box('#648190', -6.032, .965, -2.361, 14.058, 1.912, 4.22)
  b.box('#8da6a9', -6.032, 1.94, -2.361, 14.305, .149, 4.342, 'alloy')
  for (let i = 0; i < 24; i++) b.box('#a3bcb4', -12.848 + i * .589, 1.011, -.239, .146, 1.805, .144)
  for (let i = 0; i < 4; i++) {
    b.at(-11.389 + i * 2.806, 2.005, -2.897)
    coolingTower(b, 0, 0, .976)
    b.back()
  }
  for (const d of [1, 2.201, 2.781]) {
    b.bar(steel, [-13.984, .316, d], [1.361, .316, d], .082)
    b.bar(steel, [-13.984, .316, d], [-13.984, .316, -3.831], .082)
  }
  // Roof wordmark, like signage on a real building. It is part of the model.
  b.at(-6.007, 0, 3.603)
  for (let i = 0; i < 4; i++) b.box(rail, -5.46 + i * 3.63, .676, 0, .124, 1.39, .197, 'alloy')
  b.soft('#19475b', 0, 1.491, 0, 12.977, 2.209, .347, .17)
  b.soft('#16b3a4', -5.032, 1.502, .16, 1.96, 1.952, .159, .075)
  b.cross('#effff9', -5.032, 1.532, .293, 1.383, .141, 'lamp')
  b.box('#92f6e1', 1.112, .643, .192, 9.731, .045, .042, 'lamp')
  b.back()
  letters.label(chinese ? '中 心 医 院' : 'HOSPITAL', -4.885, 1.558, 3.803, 9.701, 1.728, '#f1f4ea', '', 0, .825, 700)
  glows.add(-11.016, 1.521, 3.997, 4.729, 4.199, '#40f7dc', false)
  for (const x of [-13.989, .533]) {
    b.cyl(steel, x, 2.113, -3.999, .043, 4.207, 'alloy')
    b.ball('#fe6636', x, 4.263, -3.999, .156, .189, .153, 'lamp')
    glows.add(x, 4.263, -3.999, 1.467, 1.467, '#ff6031', false)
  }
  for (let j = 0; j < 2; j++) {
    b.box('#94a6a7', -12.953 + j * 1.381, 2.518, -1.089, 1.16, .766, .652, 'alloy')
    for (let k = 0; k < 4; k++) b.box(rail, -12.953 + j * 1.381, 2.366 + k * .118, -.753, 1.048, .036, .042)
  }

  b.at(8.176, .041, .127)
  b.cyl(rail, 0, .205, 0, 4.96, .352, 'alloy', undefined, 64)
  b.cyl('#386873', 0, .412, 0, 4.85, .072, 'matte', undefined, 64)
  b.loop('#e5c885', 0, .451, 0, 4.433, .064, 'enamel', X, 72)
  b.loop('#e5f0e6', 0, .449, 0, 3.15, .072, 'enamel', X, 60)
  b.box(ivory, 0, .461, 0, 2.517, .025, .536)
  for (const i of [-1, 1]) b.box(ivory, i * 1.02, .459, 0, .521, .024, 3.311)
  for (let i = 0; i < 24; i++) {
    const angle = TAU * i / 24
    b.cyl(i % 6 ? signal : gold, Math.cos(angle) * 4.768, .483, Math.sin(angle) * 4.768, .073, .132, 'lamp', undefined, 8)
  }
  b.at(0, .448, 0)
  helicopter(b)
  b.back(); b.back()
  shadows.add(8.295, .493, .037, 5.916, 5.816, '#081820')
  shadows.add(-6.172, .018, .309, 21.12, 5.061, '#0d2438')
  b.finish(roof); letters.finish(roof)
  shadows.finish(roof, true, .79); glows.finish(roof, false, .517)
  return roof
}

function ambulance(chinese: boolean) {
  const group = new T.Group()
  const b = new Parts(), letters = new Graphics(), lights = new Pools(), shadows = new Pools()
  b.soft(charcoal, 0, .408, 0, 5.326, .308, 1.944, .132, 'alloy')
  b.soft(porcelain, .602, 1.518, 0, 4.269, 2.207, 2.026, .138)
  b.soft(ivory, -1.507, 1.298, 0, 1.824, 1.783, 1.996, .136)
  b.soft(porcelain, -2.097, .991, 0, 1.442, .879, 2.014, .129)
  b.soft(ink, -2.49, 1.767, 0, .092, .828, 1.845, .042, 'alloy', [0, 0, -.17])
  b.box(rail, -2.852, .885, 0, .049, .424, 1.116, 'alloy')
  for (let i = 0; i < 4; i++) b.box(steel, -2.883, .743 + i * .085, 0, .018, .026, 1.061, 'alloy')
  for (const s of [-1, 1]) {
    b.soft('#224052', -1.84, 1.763, s * .988, .95, .632, .056, .026, 'alloy')
    for (const x of [-.682, .323]) b.soft('#254759', x, 1.85, s * 1.016, .931, .656, .056, .024, 'alloy')
    for (const j of [-1.275, -.124, .871, 2.456]) b.box(steel, j, 1.462, s * 1.015, .019, 1.651, .027, 'alloy')
    b.box('#f27544', .046, 1.299, s * 1.028, 5.222, .183, .021)
    b.box('#1a9b98', .074, .742, s * 1.03, 5.17, .079, .03)
    b.cross('#0b9186', 1.675, 1.907, s * 1.044, .726, .033, 'enamel')
    for (let i = 0; i < 3; i++) b.box(s > 0 ? '#ff6642' : '#7693ea', 2.697, 1.168 + .196 * i, s * .983, .079, .14, .064, 'lamp')
    b.box(whiteLight, -2.806, 1.121, s * .739, .067, .189, .375, 'lamp')
    b.soft(rail, -2.257, 1.611, s * 1.166, .179, .221, .138, .051, 'alloy')
    b.bar(rail, [-2.158, 1.451, s * .98], [-2.257, 1.593, s * 1.156], .025)
    for (const x of [-1.848, 1.817]) {
      b.cyl('#142026', x, .422, s * 1.016, .42, .21, 'matte', X, 22)
      b.cyl(steel, x, .422, s * 1.122, .257, .026, 'alloy', X, 18)
      b.cyl(rail, x, .422, s * 1.146, .143, .027, 'alloy', X, 16)
      b.loop('#48525b', x, .422, s * 1.119, .345, .015, 'matte', undefined, 18)
    }
    letters.label(chinese ? '急 救   120' : 'EMS  120', -.361, .996, s * 1.053, 1.681, .349, '#126373', '', s > 0 ? 0 : Math.PI)
  }
  b.soft(rail, -1.003, 2.658, 0, .514, .127, 1.717, .052, 'alloy')
  b.box('#e2f4ff', -1.003, 2.745, 0, .463, .081, 1.655, 'lamp')
  b.box('#4189cb', -1.003, 2.782, .538, .479, .143, .54, 'lamp')
  b.box('#e45a37', -1.003, 2.782, -.538, .479, .143, .54, 'lamp')
  b.soft('#adc4c9', 1.296, 2.632, 0, 1.084, .217, 1.131, .096, 'alloy')
  b.finish(group)
  letters.finish(group)
  shadows.add(0, .014, 0, 8.16, 3.807, '#02070c')
  shadows.finish(group, true, .967)
  lights.add(-4.45, .019, 0, 6.88, 2.956, '#ffe5a6')
  lights.add(-1, 2.72, 1, 2.4, 1.5, '#50baff', false)
  lights.add(-1, .016, 1.47, 3.448, 2.654, '#4277dc')
  const flash = lights.finish(group, false, .478)!
  return { group, flash }
}

function grove(b: Parts, shadows: Pools, x: number, z: number, height: number, seed: number) {
  const rng = randomSeed(seed + 2247)
  b.at(x, 0, z, TAU * rng(), height / 4)
  b.cyl('#56453a', 0, 1.182, 0, .122, 2.35, 'matte', undefined, 7, .56)
  for (let i = 0; i < 9; i++) {
    const a = 2.4 * i, r = .65 + .45 * rng()
    const xx = Math.sin(a) * r, zz = Math.cos(a) * r
    const y = 1.914 + .15 * i
    b.bar('#72523b', [0, y - .823, 0], [xx, y, zz], .049, 'matte', 5, .27)
    for (let k = 0; k < 4; k++) {
      const f = .59 + rng() * .672
      b.ball(['#50836c', '#397561', '#609264', '#286458', '#759951'][Math.floor(rng() * 5)],
        xx * f, y + rng() * .6, zz * f, .782 + rng() * .402, .959, 1.029, 'matte', [rng(), a, rng()], 6)
    }
  }
  b.ball('#6c9361', 0, 3.554, 0, 1.201, 1.148, 1.943, 'matte', undefined, 7)
  b.back()
  shadows.add(x, .039, z, height * 1.27, height, '#092832')
}

export function surroundings(chinese: boolean) {
  const root = new T.Group(), b = new Parts(), lights = new Pools(), shadows = new Pools()
  // Road, pedestrian island, loading apron and ambulances.
  b.box('#1c3041', 0, -.327, 0, 180, .36, 136, 'matte')
  b.box('#25433f', 0, -.17, -9.274, 51.73, .295, 33.246, 'matte')
  for (const s of [-1, 1]) {
    // A low kerb and planting bed keep the tree line rooted in the site.
    b.soft('#60747b', s * 21.271, -.037, -4.169, 8.137, .166, 24.156, .077)
    b.soft('#36594c', s * 21.265, .032, -4.177, 7.794, .098, 23.816, .04, 'matte')
    b.box('#364c57', s * 28.631, -.094, -26.653, 6.412, .132, 68.704, 'matte')
    for (let j = 0; j < 16; j++) {
      b.box('#7c8f93', s * 28.62, -.022, 6.5 - 4.23 * j, .084, .015, 2.531)
    }
    for (let j = 0; j < 15; j++) {
      const y = .134 + j % 3 * .066
      b.soft(j % 2 ? '#335e4e' : '#446950', s * 17.8, y, 5.681 - 1.481 * j, 1.233, y * 1.79, 1.512, .125, 'matte')
    }
  }
  b.box('#3f5960', 0, -.112, -20.83, 138.462, .166, 6.73, 'matte')
  for (let i = -16; i < 17; i++) b.box('#708887', i * 4.087, -.026, -20.831, 2.19, .012, .07)
  for (let k = -8; k < 9; k++) {
    b.box('#719095', k * 4.43, -.041, 17.196, .084, .055, 4.109)
    b.box('#4c625a', k * 4.43, .11, 19.982, 4.312, .301, 1.163)
  }
  b.soft('#61717a', 0, -.169, -.957, 42.69, .259, 17.768, .129)
  b.soft('#85969b', 0, -.071, -.958, 41.934, .122, 17.523, .061)
  b.box('#3b505e', 0, -.056, 11.434, 138.462, .079, 7.044, 'matte')
  for (let i = -12; i <= 12; i++) {
    b.box('#ccbea0', i * 4.087, -.012, 11.382, 2.01, .012, .079)
    b.box('#64777e', i * 1.652, -.009, 6.307, .015, .009, 3.833)
  }
  for (const z of [5.706, 7.316]) b.box('#667881', .02, -.008, z, 40.46, .009, .019)
  for (let i = 0; i < 10; i++) b.box('#a7b7b7', -1.822, -.009, 8.567 + i * .643, 3.62, .013, .261)
  for (const z of [8.231, 14.573]) b.box('#c6c6b5', 0, -.009, z, 87.701, .012, .048)
  b.box('#839394', 0, -.118, 17.219, 55.581, .208, 4.631)
  b.box('#324e48', .28, -.109, 20.925, 82.62, .187, 6.666)
  for (let i = 0; i < 15; i++) {
    if (i >= 5 && i <= 9) continue
    const x = -15.208 + i * 2.19
    b.cyl(rail, x, .366, 7.694, .082, .766, 'alloy', undefined, 9)
    b.cyl('#e4ddbd', x, .617, 7.694, .085, .077, 'lamp', undefined, 9)
    shadows.add(x, .012, 7.694, .578, .471, '#0d1821')
  }
  for (const x of [-21.89, -15.641, 14.291, 22.68]) {
    b.cyl(rail, x, 2.193, 7.46, .084, 4.386, 'alloy')
    b.bar(steel, [x, 4.253, 7.46], [x, 4.417, 8.365], .046)
    b.box(whiteLight, x, 4.418, 8.501, .228, .074, .484, 'lamp')
    lights.add(x, 4.418, 8.512, 1.87, 1.87, '#ffeab9', false)
    lights.add(x, .049, 8.41, 6.842, 5.797, '#ffd08a')
  }
  for (let j = 0; j < 16; j++) {
    const x = j % 2 ? 1 : -1, z = -14.773 + Math.floor(j / 2) * 2.775
    grove(b, shadows, x * (j % 4 <= 1 ? 19.603 : 22.673), z, 3.584 + j % 6 * .796, j)
  }
  for (let j = 0; j < 7; j++) {
    grove(b, shadows, -16 + j * 5.147, -9.853, 5.193 + j % 3, j + 11)
  }
  // Uplights and canopies on either side of the entrance.
  for (const side of [-1, 1]) {
    b.box('#b4bdb2', side * 11.43, .227, 5.698, 6.345, .489, 1.282)
    b.box('#4b6659', side * 11.43, .473, 5.693, 6.211, .079, 1.181)
    for (let j = 0; j < 26; j++) {
      const x = side * (8.592 + .224 * j)
      b.ball(['#4f8466', '#2f7160', '#7b9c59'][j % 3], x, .671, 5.689 + (j % 3 - 1) * .145, .759, .686, .798, 'matte', [0, j, j * .151], 6)
    }
    for (let j = 0; j < 4; j++) {
      const x = side * (9 + j * 1.607)
      b.box('#fff0c3', x, .26, 6.343, .515, .083, .028, 'lamp')
      lights.add(x, .021, 6.653, 2.229, 1.554, '#f2c493')
    }
  }
  shadows.add(-.421, .01, 3.784, 58.441, 10.094, '#0f212b')
  const ground = b.finish(root)
  for (const obj of ground.children) if (obj.name === 'enamel' || obj.name === 'matte') obj.receiveShadow = true
  shadows.finish(root, true, .716); lights.finish(root, false, .498)
  const vehicles = [ambulance(chinese), ambulance(chinese)]
  for (const { group } of vehicles) group.traverse(child => {
    if (child.name === 'enamel' || child.name === 'alloy' || child.name === 'matte') child.castShadow = true
  })
  place(root, vehicles[0].group, -10.264, -.009, 9.927, -.077)
  place(root, vehicles[1].group, 12, -.012, 13.329, Math.PI)
  return {
    root,
    update(t: number) {
      const progress = (t / 31 + .509) % 1
      vehicles[1].group.position.x = -48.5 + progress * 97
      vehicles.forEach((v, i) => {
        const s = t * .82 + i * .636
        v.flash.material.opacity = .257 + .513 * Math.max(0, Math.cos(s * TAU)) ** 7
      })
      return progress
    },
  }
}

/** A blue-hour city with deliberately soft silhouettes. Depth fog separates the blocks.
 * Windows are a seeded surface pattern, not thousands of point lights. */
export function city() {
  const group = new T.Group(), rng = randomSeed(11)
  const skin = texture(384, 768, (ctx, w, h) => {
    ctx.fillStyle = '#273d53'; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 12; i++) for (let j = 0; j < 30; j++) {
      const value = rng()
      ctx.fillStyle = value > .96 ? '#b8a48e' : value > .87 ? '#7691a2' : value > .62 ? '#385169' : '#203547'
      ctx.fillRect(i * 32 + 5, j * 25.6 + 6, 22, 11.8)
    }
  })
  const building = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ map: skin }), 84)
  const dummy = new T.Object3D()
  const silhouettes: { x: number; z: number; w: number; h: number; d: number }[] = []
  for (let i = 0; i < 84; i++) {
    const angle = TAU * i / 84, r = 44 + rng() * 44, h = 8 + rng() ** 2 * 29
    dummy.position.set(r * Math.sin(angle), h / 2 - .11, r * Math.cos(angle))
    dummy.scale.set(5 + rng() * 7.5, h, 4.94 + rng() * 6); dummy.updateMatrix()
    silhouettes.push({ x: dummy.position.x, z: dummy.position.z, w: dummy.scale.x, h, d: dummy.scale.z })
    building.setMatrixAt(i, dummy.matrix)
    building.setColorAt(i, new T.Color().setScalar(.38 + rng() * .466))
  }
  building.frustumCulled = false
  building.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.add(building)
  const dir = new T.Vector3()
  let previous = -8
  return {
    root: group,
    update(cam: T.PerspectiveCamera) {
      // In a narrow viewport the lens can sit outside the city. Keep only the
      // distant bank, fading the building heights as the orbit passes each side.
      cam.getWorldDirection(dir)
      const a = Math.atan2(dir.x, dir.z)
      if (Math.abs(a - previous) < .00024) return
      previous = a
      for (let i = 0; i < silhouettes.length; i++) {
        const { x, z, w, h, d } = silhouettes[i]
        const y = h * smooth(-18, 16, x * dir.x + z * dir.z)
        dummy.position.set(x, y / 2 - .16, z)
        dummy.scale.set(w, Math.max(.006, y), d)
        dummy.updateMatrix()
        building.setMatrixAt(i, dummy.matrix)
      }
      building.instanceMatrix.needsUpdate = true
    },
  }
}

export function frontage(chinese: boolean) {
  const shell = new T.Group()
  const panels: { root: T.Group; side: number; f: number; index: number }[] = []
  const canopy = new Parts()
  for (let f = 0; f < 3; f++) {
    for (const side of [-1, 1]) {
      for (let index = 0; index < 8; index++) {
        const b = new Parts()
        b.box('#467889', 0, 1.882, 0, 1.854, 3.724, .074, 'window')
        b.box('#94b6be', 0, 1.879, .046, .052, 3.754, .083, 'alloy')
        b.box('#1e414e', side * .935, 1.883, .016, .058, 3.766, .101, 'alloy')
        for (const y of [.376, 2.801, 3.41]) b.box(steel, 0, y, .048, 1.876, .043, .071, 'alloy')
        b.box('#92afba', 0, .176, .012, 1.883, .333, .084)
        const group = b.finish(shell, side * (.944 + index * 1.88), f * H, 4.895)
        panels.push({ root: group, f, side, index })
      }
    }
  }
  canopy.soft('#507582', -.81, 3.432, 5.841, 8.852, .222, 2.742, .101, 'alloy')
  canopy.soft('#dbe4e1', -.81, 3.536, 5.841, 8.939, .084, 2.792, .039)
  for (const x of [-4.843, 3.223]) {
    canopy.cyl(steel, x, 1.692, 6.684, .112, 3.382, 'alloy')
    canopy.box('#819599', x, 1.671, 5.081, .158, 3.344, .169)
  }
  canopy.box(teal, -.81, 3.326, 7.238, 8.716, .584, .106)
  canopy.cross('#edfff9', -2.368, 3.329, 7.312, .409, .051)
  canopy.box('#adfff5', -.809, 3.059, 7.297, 8.521, .031, .028, 'lamp')
  const awning = canopy.finish(shell)
  const names = new Graphics()
  names.label(chinese ? '门 诊 入 口' : 'MAIN ENTRANCE', -.509, 3.33, 7.296, 2.816, .481)
  names.finish(awning)
  return {
    shell,
    update(cut: number, detail: boolean) {
      shell.visible = !detail
      if (detail) return
      for (const { root, f, side, index } of panels) {
        const v = smooth(index * .05 + f * .014, .596 + index * .05, cut)
        root.visible = v < .994
        root.position.x = side * mix(.944 + index * 1.88, 15.2 - (7 - index) * .042, v)
        root.scale.x = Math.max(.02, 1 - v)
        root.position.z = 4.895 + (7 - index) * .044 * v
      }
      awning.position.y = -.377 * cut
    },
  }
}
