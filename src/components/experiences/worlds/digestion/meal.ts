import {
  BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Group,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry,
  Vector2, Vector3, type MeshStandardMaterialParameters,
} from 'three'
import type { Frame, Lens, Nutrient, Vec } from './lens'
import { blade, braise, porcelain, ripples, seed, shadow, stock, wood, type Footprint } from './meal-art'

const { sin, cos, abs, max, min, PI, pow } = Math
const tau = 2 * PI
const white = new Color(0xffffff)
const unit = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => unit(v) ** 2 * (3 - 2 * unit(v))

/** Join swept surfaces before upload. Each ingredient draws in one pass. */
class Batch {
  private p: number[] = []
  private c: number[] = []
  private uv: number[] = []
  private idx: number[] = []
  private seams: number[] = []
  private centers: Vector3[] = []

  vert(x: number, y: number, z: number, u: number, v: number, color = white, value = 1) {
    this.p.push(x, y, z)
    this.uv.push(u, v)
    this.c.push(color.r * value, color.g * value, color.b * value)
  }

  grid(w: number, h: number, draw: (s: number, t: number, j: number) => void, wrap = true) {
    for (let j = 0; j <= h; j++) {
      const first = this.p.length / 3
      if (wrap) this.seams.push(first, first + w)
      for (let i = 0; i <= w; i++) {
        const a = first + i, b = a + w + 1
        draw(i / w, j / h, j)
        if (i < w && j < h) this.idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
    }
  }

  strand(pts: Vec[], width: number, tint: Color, count: number, sides = 8, pasta = true) {
    const spline = new CatmullRomCurve3(pts.map(p => new Vector3(...p)))
    const path = spline.getSpacedPoints(count)
    if (pasta) this.centers.push(...path)
    const axis = new Vector3(), n = new Vector3(.73, .63, .29), b = new Vector3()
    this.grid(sides, count, (u, v, j) => {
      if (!u) {
        axis.subVectors(path[min(count, j + 1)], path[max(0, j - 1)]).normalize()
        b.crossVectors(axis, n).normalize()
        n.crossVectors(b, axis).normalize()
      }
      const a = tau * u, c = cos(a), s = sin(a)
      const p = path[j], r = width * (1 + .042 * sin(v * 26 + p.x * 2))
      const y = p.y + (n.y * c + b.y * s) * r
      const shade = pasta ? .195 + .805 * smooth((y + .078) / .327) : 1
      this.vert(p.x + (n.x * c + b.x * s) * r, y, p.z + (n.z * c + b.z * s) * r, u, v, tint, shade)
    })
  }

  mesh(settings: MeshStandardMaterialParameters, tag?: Nutrient) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    const n = g.getAttribute('normal')
    const v = new Vector3()
    for (let i = 0; i < this.seams.length; i += 2) {
      const a = this.seams[i], b = this.seams[i + 1]
      v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
      n.setXYZ(a, v.x, v.y, v.z)
      n.setXYZ(b, v.x, v.y, v.z)
    }
    if (this.centers.length) {
      // Bake contact darkness into the dough, even where a second strand is hidden
      // from the camera. A small spatial grid keeps this local and runs only once.
      const grid = new Map<number, Vector3[]>()
      const cell = (x: number, y: number, z: number) =>
        Math.floor(4 * x) + Math.floor(4 * y) * 64 + Math.floor(4 * z) * 4096
      for (const p of this.centers) {
        const base = cell(p.x - .125, p.y - .125, p.z - .125)
        for (const delta of [0, 1, 64, 65, 4096, 4097, 4160, 4161]) {
          const key = base + delta
          const bin = grid.get(key)
          if (bin) bin.push(p)
          else grid.set(key, [p])
        }
      }
      const color = g.getAttribute('color')
      for (let i = 0; i < n.count; i++) {
        const x = this.p[i*3], y = this.p[i*3+1], z = this.p[i*3+2]
        const bucket = grid.get(cell(x,y,z))
        if (!bucket) continue
        let shade = 0
        const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i)
        for (const p of bucket) {
          const dx = p.x - x, dy = p.y - y, dz = p.z - z
          const d2 = dx*dx + dy*dy + dz*dz
          if (d2 > .0144) continue
          const face = dx*nx + dy*ny + dz*nz
          if (face <= 0) continue
          const d = Math.sqrt(d2)
          shade = max(shade, smooth((.12 - d) / .091) * unit(face / d + .21))
        }
        const level = 1 - .64 * shade
        color.setXYZ(i, color.getX(i) * level, color.getY(i) * level, color.getZ(i) * level)
      }
    }
    const mesh = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, ...settings }))
    if (tag) mesh.userData.inspect = tag
    return mesh
  }
}

function bowl(root: Group) {
  const base = new Batch()
  // Radius, height, position on the blue-and-white pattern. Continuous inner and outer walls.
  const profile = [
    [.001, -1.25, .01], [.60, -1.25, .06], [.636, -1.26, .085], [.65, -1.319, .1],
    [.68, -1.34, .11], [.765, -1.34, .12], [.80, -1.314, .13], [.81, -1.25, .145],
    [.828, -1.218, .15], [.865, -1.19, .154], [1.024, -1.15, .167], [1.23, -1.075, .178],
    [1.42, -.964, .195], [1.61, -.808, .216], [1.76, -.612, .28], [1.91, -.343, .439],
    [2.01, -.09, .612], [2.066, .088, .70], [2.073, .148, .75], [2.067, .179, .77],
    [2.052, .197, .782], [2.032, .204, .79], [2.006, .198, .80], [1.985, .17, .81],
    [1.962, .068, .85], [1.924, -.086, .9], [1.81, -.375, .96], [1.61, -.73, .98],
    [1.23, -.974, .99], [.4, -1.073, .999], [.001, -1.08, 1],
  ]
  base.grid(144, profile.length - 1, (u, _, j) => {
    const [radius, h, t] = profile[j]
    const a = u * tau
    base.vert(sin(a) * radius, h, cos(a) * radius, u, 1 - t, white, .69 + .31 * smooth((h + 1.4) / 1.1))
  })
  root.add(base.mesh({ map: porcelain(), roughness: .21, metalness: .025 }))
  const contact = new Mesh(new PlaneGeometry(7, 7), new MeshBasicMaterial({
    map: shadow(), transparent: true, depthWrite: false, toneMapped: false,
  }))
  contact.rotation.x = -PI / 2
  contact.position.y = -1.346
  contact.raycast = () => {}
  root.add(contact)
}

function soup(root: Group, footprints: Footprint[]) {
  const deep = new Mesh(new CircleGeometry(1.917, 112), new MeshStandardMaterial({ color: 0x4e1c05, roughness: .45 }))
  deep.position.y = -.18
  deep.rotation.x = -PI / 2
  root.add(deep)
  const waves = ripples()
  const surface = new Mesh(new CircleGeometry(1.955, 128), new MeshStandardMaterial({
    map: stock(footprints), normalMap: waves, normalScale: new Vector2(.065, .058),
    transparent: true, opacity: .83, depthWrite: false, roughness: .197,
  }))
  surface.rotation.x = -PI / 2
  surface.userData.inspect = 'fat'
  root.add(surface)

  const pools = new Batch(), random = seed(65)
  for (let i = 0; i < 193; i++) {
    const a = tau * random(), d = (1.87 - .83 * random() ** 2)
    const x = i ? d * cos(a) : 1.27, z = i ? d * sin(a) : .95
    const size = i ? .011 + .087 * random() ** 3 : .176
    const tint = new Color(i % 4 === 0 ? '#aa4102' : i % 3 ? '#942101' : '#c76103')
    const aspect = i ? .63 + .28 * random() : .76
    const segments = i ? 10 : 48
    pools.grid(segments, 4, (u, v) => {
      const t = u * tau
      const r = (1.001 - v) * size * (1 + .082 * sin(3 * t + a) + .074 * sin(2 * t - a))
      const h = .003 + min(.011, size * .12) * sin(pow(v, .57) * PI * .5)
      pools.vert(x + cos(t) * r, h, z - sin(t) * r * aspect, u, v, tint, .68 + (v ? .21 : .66))
    })
  }
  const oil = pools.mesh({ roughness: .13, metalness: .08 }, 'fat')
  root.add(oil)

  // A drop hanging from the loose end lands here. Its impact also drives the sound cue.
  const drop = new Mesh(new SphereGeometry(.025, 14, 10), new MeshStandardMaterial({ color: 0xf1a22c, roughness: .1 }))
  drop.userData.inspect = 'fat'
  const ring = new Mesh(new TorusGeometry(1, .018, 5, 52), new MeshBasicMaterial({
    color: 0xffca67, transparent: true, depthWrite: false,
  }))
  ring.rotation.x = -PI / 2
  ring.raycast = () => {}
  root.add(drop, ring)
  return (f: Frame, hand: Vector3) => {
    const t = f.reduced ? 0 : f.time
    waves.offset.set(t * .011, .014 * sin(t * .4))
    oil.position.y = .0016 * sin(1.75 * t)
    const cycle = f.age % 4.8
    drop.visible = !f.reduced && cycle > 1.6 && cycle < 2.65
    if (drop.visible) {
      const fall = unit((cycle - 2.25) / .4)
      const size = smooth((cycle - 1.6) / .5)
      drop.scale.set(size, size * (1.45 + fall), size)
      drop.position.set(.438 + hand.x * .49, (.804 + hand.y * .49) * (1 - fall * fall), .287 + hand.z * .49)
    }
    const age = (cycle - 2.65) / .92
    ring.visible = !f.reduced && age > 0 && age < 1
    if (ring.visible) {
      ring.material.opacity = .54 * (1 - age) ** 2
      ring.position.set(.438, .014, .287)
      ring.scale.setScalar(.039 + .45 * age)
    }
  }
}

function chopsticks(root: Group) {
  const sticks = new Batch()
  for (const near of [0, 1]) {
    const tip = new Vector3(-.526 + near * .027, 1.425 - near * .035, -.285 + near * .09)
    const end = new Vector3(3.36, 2.414 - near * .27, -.565 + near * .504)
    const axis = end.clone().sub(tip).normalize()
    const side = new Vector3().crossVectors(axis, new Vector3(0, 1, 0)).normalize()
    const up = new Vector3().crossVectors(axis, side)
    const pos = new Vector3()
    const profile = [[-.004, .002], [-.003, .024], [0, .035], [.006, .039], [.2, .043], [.78, .062], [.996, .068], [1, .059], [1, .001]]
    sticks.grid(24, profile.length - 1, (u, _, j) => {
      const [t, r] = profile[j]
      const a = u * tau
      const shape = r * (1 + t * .064 * cos(a * 4))
      pos.lerpVectors(tip, end, t).addScaledVector(side, cos(a) * shape).addScaledVector(up, sin(a) * shape)
      sticks.vert(pos.x, pos.y, pos.z, u, 1 - t, white, .694 + near * .185)
    })
  }
  const mesh = sticks.mesh({ map: wood(), roughness: .22 }, 'starch')
  root.add(mesh)
  return mesh
}

function noodles(root: Group, hand: Vector3) {
  const dough = new Batch(), random = seed(71)
  const shade = () => new Color(['#e6b969', '#f3cc7d', '#d59a4d', '#ecb968', '#e4b866'][Math.floor(random() * 5)])
  for (let j = 0; j < 19; j++) {
    const phase = random() * tau, deep = j < 9
    const w = deep ? 1.28 + .16 * random() : .31 + .55 * random()
    const h = .34 + .42 * random()
    const x = deep ? .097 : .41 + (random() - .5) * .43
    const z = deep ? -.16 : .09 + .34 * (random() - .5)
    const start = random() * tau
    const count = 18 + Math.floor(random() * 8)
    const height = deep ? -.093 : .023 + .055 * random()
    const line: Vec[] = []
    for (let i = 0; i < count; i++) {
      const a = start + i * .257
      const r = 1 + .164 * sin(a * 2.1 + phase) + .074 * cos(a * 5.5 + phase)
      const px = x + w * r * cos(a)
      const pz = z + h * r * sin(a) - .126 * sin(phase) * cos(a)
      const y = height + .078 * sin(a * 3 + phase) + .043 * cos(5.5 * a + phase)
      const clearance = smooth((px + .534) / .4) * smooth((1.43 - px) / .43)
        * (1 - smooth((px - .28) / .36) * smooth((.39 - pz) / .54))
      line.push([px, i && i < count - 1 ? min(y, -.13 + .33 * clearance * smooth((Math.hypot(px - .438, pz - .287) - .101) / .157)) : -.118, pz])
    }
    dough.strand(line, .027 + .011 * random(), shade(), count * 4)
  }

  // Loose arcs emerge from the stock below the pinch. Their outside edges
  // settle into the liquid at the meat and leave room for the falling drop.
  for (let j = 0; j < 5; j++) {
    const line: Vec[] = []
    for (let k = 0; k <= 20; k++) {
      const a = -1.27 + k * .279
      const x = .617 + (.421 + .071 * j) * cos(a) + .056 * sin(3 * a + .36)
      const z = .694 + (.284 + .072 * j) * sin(a) - .112 * cos(a) + .029 * cos(4 * a + .16 * j)
      const y = .094 + .067 * sin(2.7 * a + j * 1.32) + .027 * cos(6.5 * a + j * .61)
      const clear = smooth((x - .082) / .237) * smooth((z - .222) / .246) * smooth((1.32 - z) / .181)
      const rise = smooth(k / 3) * smooth((20-k) / 4)
      line.push([x, -.108 + (y + .108) * clear * rise, z])
    }
    dough.strand(line, .029 + .007 * random(), shade(), 97, 9)
  }

  // Most strands are held between the two tips. Only the loose folds spill
  // over the front stick. The free ends fan out in the buoyant stock.
  const grasp = [
    [-.355, -.31, -.312, .078, 0, .028, -.72],
    [-.277, -.391, -.238, .157, 1, .031, .29],
    [-.204, -.207, -.172, .003, 0, .033, -.66],
    [-.128, -.166, -.068, .093, 0, .034, .69],
    [-.054, -.033, .066, -.025, 0, .026, .22],
    [.021, -.043, .167, .021, 1, .031, -.42],
    [.124, .133, .262, .148, 0, .028, .81],
  ]
  for (const [i, [x, fx, landing, z, outer, radius, kink]] of grasp.entries()) {
    const y = 1.425 + (x + .526) * .254, rear = -.285 - .072 * (x + .526)
    const near = -.195 + .035 * (fx + .499), low = 1.39 + .195 * (fx + .499)
    const top = y + radius + .041, k = x * .33 + fx * .67
    const d = outer ? near + .071 : near - .068
    const fold: Vec[] = outer
      ? [[x, top, rear], [k, top + .004, rear + .072], [fx, low + .076, near],
        [fx, low + .054, near + .059], [fx + kink * .018, low - .017, d]]
      : [[x, top, rear], [x, top - .027, rear + .057], [x, y - .023, (near + rear) * .5],
        [k, low - .051, d]]
    const end = .435 + .218 * kink
    const line: Vec[] = [
      [landing - .15, -.11, -.78 + .14 * kink], [landing, .09, -.61 + .091 * kink],
      [landing - .02, .31, -.528 + kink * .102],
      [x * .88 - .012, .68, -.419 + .052 * kink],
      [x + .064, .96, -.462 + .061 * kink],
      [x + .017 * kink, y - .158, rear - .077], [x, y + .008, rear - .073],
      [x, top - .027, rear - .058], ...fold,
      [fx + .024 * kink, low - .21, d + .018 * kink],
      [fx * .853 + .043 + .021 * kink, .918, d * .77 + z * .53],
      [fx * .669 + landing * .142 + .026 * kink, .681, z * .8 + d * .64],
      [landing - .052 + .043 * kink, .413, z + .37 * d],
      [landing + .039 * kink, .235, z + .105],
      [landing + .114, .161 + .043 * kink, z + end],
      [landing + .281, .063 + i * .012, z + end + .076], [landing + .362, -.12, z + end],
    ]
    dough.strand(line, radius, shade(), 142, 10)
  }
  dough.strand([[.17, -.09, -.791], [.189, .43, -.467], [.199, .811, -.423],
    [.233, 1.437, -.417], [.245, 1.634, -.413], [.237, 1.691, -.336],
    [.208, 1.648, -.266], [.214, 1.536, -.228], [.273, 1.358, -.157],
    [.394, 1.116, .096], [.446, .902, .271], [.438, .831, .287]], .032, shade(), 84, 10)
  const mesh = dough.mesh({ roughness: .265, metalness: .021 }, 'starch')
  const sway = { value: 0 }
  mesh.material.onBeforeCompile = s => {
    s.uniforms.mealHand = { value: hand }
    s.uniforms.mealPhase = sway
    s.vertexShader = 'uniform vec3 mealHand; uniform float mealPhase;\n' + s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float lifted=smoothstep(.15,1.46,position.y);
       transformed+=lifted*mealHand;
       transformed.x+=sin(lifted*3.14159)*.018*sin(position.x*12.+position.y*4.-mealPhase*1.8);`,
    )
  }
  root.add(mesh)
  return sway
}

const cuts = [
  [-1.022, -.481, .093, -.234, .635, .373, .193, .093],
  [-1.103, -.079, .103, .241, .674, .391, .352, .123],
  [-1.042, .357, .114, .142, .652, .368, .252, -.061],
  [-.863, .787, .131, .68, .677, .403, .371, -.078],
  [-.318, 1.084, .085, .32, .533, .419, .211, .097],
]

function contour(a: number, i: number) {
  const phase = 2.1 + i * 1.17
  return 1 + .114 * sin(3 * a + phase) + .071 * sin(5 * a - phase)
    + .043 * cos(7 * a + phase) + .026 * sin(14 * a + 1.7 * phase) + .017 * cos(23 * a + i * 6)
}

function fold(i: number, x: number, z: number) {
  const [, , cy, , w, , slope, twist] = cuts[i]
  const phase = 2.1 + i * 1.17
  return cy - z * slope + x * twist + .038 * sin(5 * x + phase) - .086 * x*x
    + .018 * cos(13 * z + phase) + .007 * sin(27 * x - z * 12)
    + .127 * smooth((abs(x) / w - .59) / .52) * sin(phase + z * 6)
}

function beef(root: Group, footprints: Footprint[]) {
  const slices = new Batch(), map = braise()
  for (const [i, [cx, cz, , angle, width, depth]] of cuts.entries()) {
    footprints.push([cx, cz, width * 1.29, depth * 1.36, angle, .775])
    const profile = [
      [.001, -.052, .35], [.832, -.052, .39], [.979, -.049, .43],
      [1.004, -.033, .44], [1.008, .012, .47], [.996, .042, .56], [.962, .053, .69],
    ]
    for (let j = 0; j < 17; j++) profile.push([.931 - .0581 * j, .056, .996])
    slices.grid(84, profile.length - 1, (u, _, j) => {
      const [fraction, thickness, shade] = profile[j], a = u * tau
      const r = contour(a, i) * fraction
      const x = r * width * sin(a)
      const z = r * depth * cos(a) + .065 * x * sin(a * 3 + i)
      const y = thickness + fold(i,x,z)
      const px = cx + x * cos(angle) + z * sin(angle), pz = cz + z * cos(angle) - x * sin(angle)
      let light = shade * (1 + .056 * sin(a * 8 + i)) * (.48 + .52 * smooth(y / .163))
      if (cuts[i + 1]) {
        const [nx,nz,,rot,w,d] = cuts[i + 1]
        const rx = ((px - nx) * cos(rot) - (pz - nz) * sin(rot)) / w
        const rz = ((pz - nz) * cos(rot) + (px - nx) * sin(rot)) / d
        const gap = Math.hypot(rx,rz) - contour(Math.atan2(rx,rz), i + 1)
        light *= .42 + .58 * smooth((gap + .08) / .39)
      }
      // Keep the slices in separate atlas cells, with room for lower texture mips.
      const s = .5 + r * sin(a + .15) * .383
      const t = .5 + r * cos(a + .15) * .379
      slices.vert(px, y, pz, (i % 3 + s) / 3, 1 - (Math.floor(i / 3) + t) / 2, white, light)
    })
  }
  const meat = slices.mesh({ map, bumpMap: map, bumpScale: .019, roughness: .298 }, 'protein')
  root.add(meat)
  return meat
}

function greens(root: Group, footprints: Footprint[]) {
  const batch = new Batch()
  const dark = new Color(0x184816), green = new Color(0x5d9122)
  const stalk = new Color(0xc3cb72), midrib = new Color(0x92b638)
  // Stems tuck into a single bunch. Blades spread apart and cup towards their tips.
  const layout = [
    [.29, -.04, .46, -1.63, .347, .14],
    [.41, -.016, 1.068, -1.371, .414, .22],
    [.442, .011, 1.611, -.915, .416, .196],
    [.457, .093, 1.758, -.329, .358, .145],
    [.52, .082, 1.583, .283, .296, .118],
  ]
  const blend = new Color()
  for (const [i, [x0, z0, x1, z1, width, tip]] of layout.entries()) {
    const len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len
    footprints.push([(x0+x1)*.5, (z0+z1)*.5, len * .63, width * 1.27, Math.atan2(-dz,dx), .59])
    const row: Vec[] = []
    batch.grid(36, 50, (u, t) => {
      const s = u * 2 - 1
      const w = width * (.251 + .739 * smooth((t - .175) / .49)) * Math.sqrt(max(.0003, 1 - smooth((t - .69) / .323)))
      const edge = abs(s)
      const frill = sin(24 * t + 3 * s + i) + .38 * sin(51 * t + s * 5 + i)
      const run = s * w * (1 + .081 * frill * edge ** 2)
      const bow = .106 * sin(t * PI) * sin(i * 2.7)
      const x = x0 + dx * t * len + dz * (run + bow)
      const z = z0 + dz * t * len - dx * (run + bow)
      const vein = abs(sin((t - .162 * edge - .076 * s * s) * 23))
      const rib = 1 - smooth(edge / (.29 - .227 * t))
      const y = .087 - .209 * (1 - smooth(t / .198)) + .123 * sin(t * 3.2) + t * tip + i * .013 + .084 * edge * edge * sin(t * PI)
        + frill * edge * .033 * t + .023 * rib + .009 * vein + .024 * s * sin(i * 2)
      if (s === 0) row.push([x, y + .006, z])
      const blade = smooth((t - .23) * 3.08)
      blend.copy(stalk).lerp(green, .34 * (1 - rib) + .66 * blade)
      blend.lerp(dark, blade * (.67 + .22 * sin(6 * s + 3 * t + i)))
      blend.lerp(midrib, (.19 * (1 - smooth(vein * 3.5)) + rib * .61) * blade)
      batch.vert(x, y, z, u, t, blend, (.83 + .13 * frill * edge + .15 * (1 - vein)) * (.74 + .26 * smooth(t * 3)))
    }, false)
    batch.strand(row.slice(0, 40), .012, midrib, 36, 6, false)
  }
  const veins = blade()
  const bunch = batch.mesh({ map: veins, bumpMap: veins, bumpScale: .006, side: DoubleSide, roughness: .29 }, 'fibre')
  root.add(bunch)
  return bunch
}

/** Pieces follow the nearest surface, including the folds in the beef. */
function garnish(root: Group, meat: Mesh, footprints: Footprint[]) {
  const stock = new Batch(), braised = new Batch(), random = seed(21)
  const green = new Color(0x3e7b17), pale = new Color(0xaec252)
  const red = new Color(0xa11605), orange = new Color(0xc63504), yellow = new Color(0xe4b469)
  const tint = new Color()
  const patches = [
    [.37, .97, .29, .23], [.03, -1.21, .49, .19], [1.18, .67, .41, .21],
    [.68, 1.29, .27, .29], [-1.1, -1.06, .31, .245], [-.26, 1.588, .32, .26],
    [1.531, .449, .273, .19], [.384, -.92, .42, .32],
  ]
  function vertex(i: number, x: number, y: number, z: number, u: number, v: number, shade: number) {
    if (i < 0) stock.vert(x,y,z,u,v,tint,shade)
    else {
      const [cx,cz,,a] = cuts[i]
      braised.vert(cx + x*cos(a) + z*sin(a), fold(i,x,z) + .056 + y,
        cz + z*cos(a) - x*sin(a), u, v, tint, shade)
    }
  }
  const occupied: number[][] = []
  for (let k = 0; k < 146; k++) {
    const i = k < 32 ? Math.floor(random() * cuts.length) : -1
    const batch = i < 0 ? stock : braised
    const [cx,cz,rx,rz] = i < 0 ? patches[k % patches.length] : [0, -.093, .432, .132]
    const a = random() * tau, r = Math.sqrt(random())
    const x = cx + rx * cos(a) * r, z = cz + rz * sin(a) * r
    if (Math.hypot(x,z) > 1.81 || Math.hypot(x - 1.27,z - .95) < .23) continue
    const chili = random() < .33, grain = random() < .35
    const w = grain ? .023 + .015 * random() : .031 + .049 * random()
    if (occupied.some(([j,px,pz,pw]) => j === i && Math.hypot(x-px,z-pz) < .025 + w + pw)) continue
    occupied.push([i,x,z,w])
    const d = grain ? .013 : w * (.29 + .62 * random())
    const angle = tau * random(), tilt = (random() - .5) * .72
    const h = grain ? .008 : .009 + .017 * random()
    if (i < 0) footprints.push([x,z,1.62*w,1.78*d,angle,grain ? .31 : .52])
    const profile = grain
      ? [[.014, -1], [.925, -.5], [1, .04], [.825, .66], [.04, .96]]
      : [[.72, -.98], [1, -.9], [1.01, .86], [.94, 1], [.671, 1], [.632, -.91]]
    const length = grain || random() < .53 ? 1 : .16 + .68 * random()
    const strength = random() * .47
    batch.grid(14, profile.length - 1, (u, _, j) => {
      const [rad,v] = profile[j], t = u * tau * length
      const p = sin(t) * w * rad, q = cos(t) * d * rad + .008 * sin(t * 2)
      const y = .002 + h * (1 + v) + tilt * q + .004 * sin(t * 3) + .07 * p
      if (grain) tint.copy(yellow)
      else tint.copy(chili ? red : green).lerp(chili ? orange : pale, strength + (j < 3 ? .07 : .36))
      vertex(i, x + p * cos(angle) + q * sin(angle), y, z + q * cos(angle) - p * sin(angle), u, v, j < 2 ? .5 : .91)
    }, length === 1)
  }
  // Serrated tips and a raised midrib on two sprigs resting on the meat.
  for (const [i, x0, z0, angle] of [[1,-.19,-.11,2.9], [3,.173,-.07,-.24]]) {
    for (const side of [-1,0,1]) {
      const a = angle + side * .879, length = side ? .178 : .227
      braised.grid(12, 16, (u,v) => {
        const s = u * 2 - 1, width = .071 * Math.sqrt(sin(PI*v)) * (.8 + .24 * sin(27*v + side))
        const x = length * v, z = width * s
        const y = .028 - .011 * abs(s) + .018 * sin(5*v + side) + .011 * sin(s * 3)
        tint.copy(green).lerp(pale, abs(s) < .06 ? .4 : .06)
        vertex(i,x0 + x*cos(a) + z*sin(a),y,z0 + z*cos(a) - x*sin(a),u,v,.712 + .31 * v)
      }, false)
    }
  }
  const finish: MeshStandardMaterialParameters = { side: DoubleSide, roughness: .39 }
  root.add(stock.mesh(finish, 'fibre'))
  meat.add(braised.mesh(finish, 'fibre'))
}

/** Soft, broken plumes, always facing the viewer. They are occluded by the solid food. */
function steam(root: Group) {
  const random = seed(981)
  const pos: number[] = [], uv: number[] = [], params: number[] = [], indices: number[] = []
  for (let i = 0; i < 14; i++) {
    const phase = i * tau / 14
    const x = 1.34 * sin(phase), z = -.47 + .8 * cos(phase)
    const width = .66 + .42 * random(), height = 1.35 + 1.24 * random()
    for (let j = 0; j < 4; j++) {
      pos.push(x, .084, z)
      uv.push(j & 1, j >> 1)
      params.push(width, height, 15.317 * i)
    }
    const k = i * 4
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setAttribute('plume', new Float32BufferAttribute(params, 3))
  geo.setIndex(indices)
  const material = new ShaderMaterial({
    depthWrite: false, transparent: true, toneMapped: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `
      attribute vec3 plume;
      varying vec2 windowUV;
      varying float offset;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        p.xy += vec2(uv.x-.5,uv.y)*plume.xy;
        gl_Position = projectionMatrix * p;
        windowUV=uv;
        offset=plume.z;
      }`,
    fragmentShader: `
      varying vec2 windowUV;
      varying float offset;
      uniform float clock;
      float hash(vec2 q) {
        vec3 h = fract(q.xyx*vec3(.1031,.103,.0973));
        h += dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x),
                   mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.)), f.x), f.y);
      }
      void main() {
        vec2 uv = windowUV;
        float t = clock*.47+offset;
        vec2 v = vec2(uv.x*3.2+offset,uv.y*5.8-t*1.36);
        float w = noise(v + .55*noise(v*2.5));
        float band = uv.x - .5 + sin(uv.y*7.-t)*(.036+.105*uv.y)
          + (w-.5)*(.18+uv.y*.31);
        float mist = exp(-band*band/(.003+.018*uv.y));
        float haze = smoothstep(.13,.89,w)*(.42+.58*noise(v*2.+5.19));
        float a = mist * haze * smoothstep(.01,.19,uv.y)*(1.-smoothstep(.25,1.,uv.y));
        a *= 1.-smoothstep(.32,.5,abs(uv.x-.5));
        gl_FragColor = vec4(vec3(1.,.90,.75),a*.14);
        #include <colorspace_fragment>
      }`,
  })
  const vapor = new Mesh(geo, material)
  vapor.renderOrder = 5
  vapor.raycast = () => {}
  root.add(vapor)
  return material.uniforms.clock
}

export function makeMeal(): Lens {
  const root = new Group()
  const hand = new Vector3()
  bowl(root)
  const footprints: Footprint[] = [[.18,.178,1.22,.858,.17,.425]]
  const meat = beef(root, footprints), leaves = greens(root, footprints)
  const lift = noodles(root, hand)
  const sticks = chopsticks(root)
  garnish(root, meat, footprints)
  const stockMotion = soup(root, footprints)
  const haze = steam(root)
  const tracked = new Vector3(-.12, 1.36, -.13)
  let protein = 0, fibre = 0

  return {
    root,
    shot: () => ({ eye: [.26, 2.97, 5.63], look: [.105, .144, 0], min: 1.27 }),
    frame(f) {
      const t = f.reduced ? 0 : f.time
      lift.value = t
      haze.value = t
      const blend = f.reduced || !f.dt ? 1 : 1 - Math.exp(-f.dt * 5)
      protein += (Number(f.nutrient === 'protein') - protein) * blend
      fibre += (Number(f.nutrient === 'fibre') - fibre) * blend
      meat.position.y = protein * (.039 + .006 * sin(t * 2))
      leaves.position.y = fibre * (.036 + .006 * sin(t * 2))
      hand.set(.044 * sin(1.056 * t), .04 * sin(1.42 * t), .021 * cos(1.056 * t))
      sticks.position.copy(hand)
      stockMotion(f, hand)
      switch (f.nutrient) {
        case 'starch': tracked.set(-.047, 1.265, -.078).add(hand); break
        case 'protein': tracked.set(-1.014, .212 + meat.position.y, .313); break
        case 'fat': tracked.set(1.27, .03, .95); break
        case 'fibre': tracked.set(1.103, .396 + leaves.position.y, -.548); break
      }
    },
    marker(out) { out.copy(tracked); return true },
  }
}
