import * as T from 'three'
import { crown, DEG, hexRadius, hinge, mirrorLayout, OPTICS, primary, shaftEccentricity, SIDES, tripod, vertex, wingAngle, type Flight, type Point, type Side } from './model'
import { around, between, finish as m, group, offset, Parts, point, unit } from './parts'

const hexagon = (r: number): [number, number][] => Array.from({ length: 6 }, (_, i) => [r * Math.cos(i * Math.PI / 3), r * Math.sin(i * Math.PI / 3)])
const a = Math.PI / 3

/** The seams have an exposed bevel and a dark substrate underneath. Subdivide
 * each hexagon as six triangles to keep even the grazing silhouette curved. */
function segment(mirror: Parts, frame: Parts, x: number, y: number, id: number) {
  const patch = (radius: number, angle: number, inset = 0) => primary(x + radius * Math.cos(angle), y + radius * Math.sin(angle), inset)
  const centre = primary(x, y)
  const div = 5, r = hexRadius - .0038
  const face = (u: number, v: number) => {
    const p = primary(u, v)
    const n = unit([-p[0], -p[1], OPTICS.radius - (1 + OPTICS.conic) * p[2]])
    const dx = Math.abs(u-x), dy = Math.abs(v-y)
    const rim = r*Math.sqrt(3)/2 - Math.max(dy,dx*Math.sqrt(3)/2+dy/2)
    return mirror.v(p, n, m.mirror, id, rim)
  }
  for (let i = 0; i < 6; i++) {
    const phi = i * a, next = phi + a
    const corner = [Math.cos(phi), Math.sin(phi)]
    const other = [Math.cos(next), Math.sin(next)]
    let prev: number[] = []
    for (let row = 0; row <= div; row++) {
      const line = []
      for (let j = 0; j <= row; j++) {
        const u = (corner[0] * (row - j) + other[0] * j) * r / div
        const v = (corner[1] * (row - j) + other[1] * j) * r / div
        line.push(face(x + u, y + v))
        if (j) mirror.tri(prev[j - 1], line[j - 1], line[j])
        if (j && j < row) mirror.tri(prev[j - 1], line[j], prev[j])
      }
      prev = line
    }
    for (let k = 0; k < div; k++) {
      const along = (r: number, z: number, t: number) => {
        const u = (corner[0] * (div - t) + other[0] * t) * r / div
        const v = (corner[1] * (div - t) + other[1] * t) * r / div
        return primary(x + u, y + v, z)
      }
      frame.quad(along(r, 0, k), along(hexRadius, .005, k), along(hexRadius, .005, k + 1), along(r, 0, k + 1), m.trim)
      frame.quad(along(hexRadius, .005, k), along(hexRadius, .067, k), along(hexRadius, .067, k + 1), along(hexRadius, .005, k + 1), m.nickel)
      const near = along(hexRadius, .067, k), far = along(hexRadius, .067, k + 1)
      frame.quad(near, along(.743, .106, k), along(.743, .106, k + 1), far, m.dark)
    }
    const inner = patch(.52, phi, .132)
    frame.tube(inner, patch(.52, next, .132), .026, m.steel, 6)
    // The hexapod lives behind the plate, clear of the light path.
    frame.tube(inner, patch(.36, phi + (i % 2 ? -.37 : .37), .284), .048, m.nickel, 8)
    frame.tube(inner, patch(.47, phi, .165), .06, m.brass, 8)
    frame.tube(patch(.636, phi, .273), patch(.636, next, .273), .046, m.carbon, 6)
  }
  frame.plate(offset(centre, 0, 0, -.138), hexagon(.59), .043, m.dark, .008)
  frame.plate(offset(centre, 0, 0, -.333), hexagon(.632), .079, m.carbon, .01)
  frame.tube(offset(centre, 0, 0, -.162), offset(centre, 0, 0, -.31), .108, m.steel)
}

/** Shroud edges follow just the exterior zigzag. The mating zigzags on
 * adjoining wings need unoccupied swept volume while they unlatch. */
function border(b: Parts, x: number, y: number, wing: number) {
  const edge = (i: number, back: number, radius: number) => {
    const toward = Math.cos(i*a) * Math.sign(x)
    const corner = Math.abs(y + Math.sin(i*a)*hexRadius) > 1.86
    if (corner && (wing ? toward < -.42 : toward > .8)) radius *= .88
    return primary(x + radius*Math.cos(i*a), y + radius*Math.sin(i*a), back)
  }
  for (let i = 0; i < 6; i++) {
    const u = x + Math.cos((i + .5) * a) * (OPTICS.flat + OPTICS.gap)
    const v = y + Math.sin((i + .5) * a) * (OPTICS.flat + OPTICS.gap)
    const outside = Math.hypot(u, v) > 2.75
    const seam = (Math.abs(u) > 1.6) !== (wing !== 0)
    if (!outside && !seam) continue
    const r = outside ? .818 : .702
    const front = outside ? .045 : .122
    b.quad(edge(i, front, .746), edge(i, front, r), edge(i + 1, front, r), edge(i + 1, front, .746), m.black)
    const back = outside ? r-.022 : .601
    b.quad(edge(i, front, r), edge(i, .365, back), edge(i + 1, .365, back), edge(i + 1, front, r), m.darkFoil)
    b.tube(edge(i, front + .007, r), edge(i + 1, front + .007, r), .011, m.nickel, 6)
    for (const t of [.12, .88]) {
      const o = point(edge(i, front, r), edge(i + 1, front, r), t)
      b.bolt(o[0], o[1], o[2], .012)
    }
  }
}

function baffle(b: Parts) {
  b.plate([0, 0, -.085], hexagon(.733), .18, m.carbon, .014)
  b.tube([0, 0, 0], [0, 0, .096], .598, m.dark, 24, .544)
  b.tube([0, 0, .096], [0, 0, .118], .543, m.black, 24)
  const octagon = [[-.44,-.288],[-.31,-.413],[.31,-.413],[.44,-.288],[.44,.275],[.255,.428],[-.255,.428],[-.44,.275]] as [number, number][]
  const ring = (scale: number) => octagon.map(([x,y]) => [x * scale, y * scale] as [number, number])
  for (let i = 0; i < 8; i++) {
    const q = (n: number, z: number, k: number) => [octagon[n % 8][0] * k, octagon[n % 8][1] * k, z] as Point
    b.quad(q(i,.11,1.03), q(i+1,.11,1.03), q(i+1,.742,.67), q(i,.742,.67), m.carbon)
    b.tube(q(i,.11,1.04), q(i,.754,.69), .009, m.nickel, 6)
    b.bolt(...q(i,.764,.63), .013)
  }
  b.plate([0, 0, .746], ring(.7), .032, m.dark, .009)
  b.box([0, 0, .765], [.46, .317, .024], m.gasket, .009)
  for (let i = 0; i < 7; i++) b.box([0, .14 - i * .041, .782], [.432, .005, .01], m.black)
  b.tube([0, 0, .779], [0, 0, .785], .092, m.dark, 24)
  b.tube([0, 0, .785], [0, 0, .792], .081, m.gasket, 24)
  for (const s of SIDES) {
    b.box([s*.274,.016,.765],[.031,.323,.039],m.wrap,.007)
    for (let j=0;j<4;j++) b.bolt(s*.274,j*.096-.13,.786,.011,m.steel)
    b.cable([[.498*s,-.23,.097],[.43*s,-.301,.16],[.337*s,-.217,.63],[.297*s,-.187,.733]],.014,m.dark,6)
  }
}

function backplane(b: Parts) {
  baffle(b)
  // Black instrument bay, with a pitched roof clear of the folded upper strut.
  b.box([0, -.995, -1.027], [2.26, 2.60, 1.296], m.darkFoil, .067)
  b.box([0, -1.98, -.952], [1.95, 1.72, 1.15], m.carbon, .04)
  for (const side of SIDES) {
    // Fixed ears of the instrument radiator hinge on the aft face of ISIM.
    b.box([side*.92, .044, -1.717], [.078, .168, .154], m.nickel, .012)
    b.tube([side*.881, .044, -1.801], [side*.957, .044, -1.801], .067, m.steel, 12)
    b.tube([side*.957, .044, -1.801], [side*.974, .044, -1.801], .036, m.brass, 8)
  }
  b.box([0, 1.21, -.517], [1.71, 1.83, .292], m.wrap, .035)
  for (const side of SIDES) {
    const x = side * 1.14
    for (let i = 0; i < 5; i++) {
      const lo = -2.18 + .75 * i, hi = lo + .75
      const rear = Math.max(.624, 1.63 - Math.max(0, hi - .49) * .78)
      b.tube([x, lo, -.372], [x, hi, -rear], .043, m.dark, 7)
      b.tube([x, hi, -.372], [x, hi, -rear], .031, m.nickel, 6)
      b.tube([x, lo, -.376], [x, hi, -.376], .064, m.dark, 8)
      b.box([side * .676, lo + .347, -.435], [1.29, .72, .108], m.carbon, .01)
    }
    for (const h of [-1.648, 1.648]) {
      b.tube([side * hinge.x, h - .131, hinge.z], [side * hinge.x, h + .131, hinge.z], .087, m.nickel, 14)
      for (const dir of SIDES) b.box([side * 1.473, h+dir*.112, -.259], [.366, .048, .15], m.dark, .01)
      b.tube([side * hinge.x, h - .024, hinge.z], [side * hinge.x, h + .024, hinge.z], .094, m.brass, 14)
    }
    b.tube([side * .77, 1.8, -.55], [side * .29, 3.29, -.12], .063, m.carbon)
    b.tube([side * .92, -2.43, -.695], [side * .34, -3.327, -.51], .073, m.nickel)
    b.cable([[x, -2.493, -.98], [x * 1.05, -1.4, -1.15], [x * 1.05, .28, -1.15], [x * .7, 1.25, -.81]], .021, m.copper)
    b.box([side * 1.315, -2.784, .132], [.327, .214, .502], m.dark, .028)
    b.box([side * 1.34, -2.74, -.237], [.222, .22, .42], m.wrap, .022)
    b.tube([side * 1.181, -2.73, .38], [side * 1.462, -2.73, .38], .1, m.nickel, 18)
    b.tube([side * 1.38, -2.73, .38], [side * 1.437, -2.73, .38], .12, m.brass, 16)
    b.tube([side * 1.462, -2.73, .38], [side * 1.474, -2.73, .38], .057, m.dark, 8)
  }
  b.tube([0, -3.49, -.52], [0, -2.63, -.62], .444, m.wrap, 16, .566)
  for (const s of SIDES) {
    b.tube([s*.41,-3.405,-.52],[s*1.304,-2.774,-.248], .077,m.carbon)
    b.cable([[s*.194,-3.39,-.214],[s*.473,-3.352,-.194],[s*1.032,-2.835,-.135],[s*1.298,-2.772,-.1]],.027,m.silver)
    b.box([s*1.285,-2.861,-.023],[.284,.234,.179],m.wrap,.022)
    b.tube([s*1.312,-2.728,.26],[s*1.212,-2.66,.01],.064,m.dark,8)
  }
  b.tube([0,-3.502,-.52],[0,-3.43,-.52],.464,m.nickel,24,.461)
  b.box([0, 3.25, -.088], [.476, .84, .169], m.carbon, .018)
  b.tube([-.168, crown[1], crown[2]], [.168, crown[1], crown[2]], .133, m.dark, 18)
  b.tube([-.105, crown[1], crown[2]], [.105, crown[1], crown[2]], .138, m.brass, 18)
}

function wingFrame(b: Parts, side: Side) {
  const x = side * 2.23
  b.box([x, 0, -.245], [.65, 3.74, .17], m.darkFoil, .028)
  b.box([side * 1.988, 0, -.225], [.112, 3.43, .19], m.carbon, .011)
  for (const s of SIDES) {
    b.tube([side * (hinge.x+.089), s * 1.65, hinge.z], [x, s * 1.65, -.267], .051, m.dark)
    b.tube([x, s * 1.74, -.362], [side * 1.893, s * .74, -.341], .062, m.carbon)
    b.tube([x, s * 1.53, -.344], [side * 2.782, s * .684, -.149], .049, m.dark)
    b.plate([x, s * 1.982, -.073], [[-.265,-.087],[.265,-.087],[.224,.041],[-.224,.041]], .181, m.darkFoil, .02)
  }
  for (let j = 0; j < 6; j++) {
    b.box([x, (j - 2.5) * .56, -.342], [.525, .533, .056], j === 1 ? m.silver : m.carbon, .016)
  }
}

function spar(length: number, parent: T.Object3D, material: T.Material, name: string) {
  const b = new Parts()
  // The shafts sit to one side of the pin axis so the elbow can fold flat.
  const dy = shaftEccentricity
  b.tube([0, dy, .045], [0, dy, length-.045], .069, m.carbon, 12)
  b.tube([0, dy, .175], [0, dy, length - .175], .071, m.silver, 12)
  b.cable([[-.054,dy-.046,.083],[-.054,dy-.05,length*.4],[-.054,dy-.047,length-.084]], .009,m.steel,5)
  for (const f of [.08, .91, .49]) {
    b.tube([0, dy, length * f], [0, dy, length * f + .062], .077, m.dark, 12)
    b.tube([0, dy, length * f+.03], [0, dy, length * f + .049], .078, m.steel, 12)
  }
  b.tube([-.116, 0, length], [.116, 0, length], .112, m.dark, 18)
  b.tube([-.126, 0, length], [.126, 0, length], .053, m.steel, 12)
  return b.mesh(material, name, parent)
}

function secondary(assembly: T.Group, material: T.Material) {
  const b = new Parts()
  const d = OPTICS.separation, r = OPTICS.secondary / 2, c: Point = [0, 0, d]
  // Convex secondary with a retaining ring and fabric-wrapped drive housing.
  for (let j = 0; j < 6; j++) {
    const u = r * j / 6, v = r * (j + 1) / 6
    b.tube(offset(c, 0, 0, u * u / (2 * OPTICS.secondaryRadius)), offset(c, 0, 0, v * v / (2 * OPTICS.secondaryRadius)), u || .001, m.trim, 40, v, false)
  }
  b.tube(offset(c, 0, 0, .039), offset(c, 0, 0, .074), r + .044, m.dark, 40, r + .063)
  b.tube(offset(c, 0, 0, .076), offset(c, 0, 0, .257), .427, m.darkFoil, 32, .465)
  b.tube(offset(c, 0, 0, .258), offset(c, 0, 0, .36), .458, m.carbon, 32, .323)
  b.tube(offset(c, 0, 0, .361), offset(c, 0, 0, .384), .271, m.dark, 24)
  for (let i = 0; i < 12; i++) {
    const f = i * Math.PI / 6
    b.tube(around(c, .404, f, .072), around(c, .467, f, .256), .011, m.nickel, 5)
    b.bolt(...around(c, .242, f, .384), .012, m.nickel)
  }
  // Rear cover and edge band of the secondary drive are seen in silhouette.
  b.tube([0,0,d+.312],[0,0,d+.344],.403,m.nickel,36,.373,false)
  b.tube([0,0,d+.38],[0,0,d+.398],.252,m.wrap,28,.235)
  b.tube([0,0,d+.399],[0,0,d+.419],.141,m.carbon,20,.114)
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4
    b.tube(around(c,.139,a,.39),around(c,.227,a,.395),.009,m.dark,6)
    b.bolt(...around(c,.225,a,.396),.014,m.steel)
  }
  const s = tripod(1)
  for (const { base, head } of [s.left, s.right]) {
    b.tube(base, head, .069, m.silver, 12)
    b.cable([offset(base, 0, -.047, .046), offset(point(base, head, .65), 0, -.060, .048), offset(head, 0, -.045, .045)], .01, m.black)
    for (const [t, len] of [[0,.046],[.245,.015],[.60,.037],[.794,.015],[.924,.076]]) {
      b.tube(point(base, head, t), point(base, head, t + len), .078, m.carbon, 12)
      b.tube(point(base, head, t), point(base, head, t + .003), .08, m.nickel, 12)
    }
    b.box(head, [.163,.164,.207], m.dark, .015)
    const side = Math.sign(base[0])
    b.tube(offset(head,-.115*side,0,0),offset(head,.114*side,0,0),.064,m.nickel,12)
    b.cable([offset(head,.036*side,-.081,0),offset(head,.105*side,-.052,.156),
      offset(head,.043*side,.052,.226),[.24*side,-.061,d+.379]],.017,m.steel,6)
  }
  b.tube([-.128, .34, 7.36], [.128, .34, 7.36], .109, m.nickel, 14)
  const assemblyPivot = group(assembly, 'Secondary mirror supports', s.left.base)
  const mount = b.mesh(material, 'Convex secondary and two lower legs', assemblyPivot)
  mount.position.set(...s.left.base).negate()
  const proximal = spar(Math.hypot(s.knee[1] - s.crown[1], s.knee[2] - s.crown[2]), assembly, material, 'Upper spar')
  const distal = spar(Math.hypot(s.knee[1] - s.joint[1], s.knee[2] - s.joint[2]), assembly, material, 'Folding spar')
  return (open: number) => {
    const pose = tripod(open)
    assemblyPivot.rotation.x = pose.angle
    between(proximal, pose.crown, pose.knee)
    between(distal, pose.knee, pose.joint)
    return pose
  }
}

function aftRadiator(assembly: T.Group, material: T.Material) {
  const origin: Point = [0, .044, -1.801]
  const r = new Parts()
  r.box([0, -.582, 0], [1.76, 1.19, .128], m.carbon, .023)
  r.box([0, -.653, -.082], [1.396, .842, .048], m.silver, .012)
  r.box([0, -.12, -.097], [1.557, .173, .038], m.silver, .007)
  for (const s of SIDES) {
    r.box([s * .797, -.66, -.079], [.082, .91, .025], m.steel, .005)
    r.tube([s * .743, 0, 0], [s * .880, 0, 0], .087, m.dark, 12)
    r.tube([s * .843, 0, 0], [s * .875, 0, 0], .089, m.steel, 12)
    for(let j=0;j<5;j++) r.bolt(s*.797,-.297-j*.184,-.103,.019)
    r.cable([[s*.653,-.09,-.131],[s*.612,-.28,-.149],[s*.264,-.225,-.15],[0,-.262,-.149]],.018,m.dark)
  }
  const panel = r.mesh(material, 'Aft instrument radiator', assembly)
  panel.position.set(...origin)

  // Accordion side blankets bridge the fixed rear wall and the hinged panel.
  // The two boundaries follow those rigid frames exactly.
  const fan = new Parts(), folds = 8
  for (const side of SIDES) for (let i=0;i<=folds;i++) {
    const k=fan.v([0,0,0],[side,0,0],m.wrap)
    fan.v([0,0,0],[side,0,0],m.wrap)
    if(i) fan.face(k-2,k-1,k+1,k)
  }
  const skirts = fan.mesh(material,'Radiator side blankets',assembly)
  skirts.position.copy(panel.position)
  skirts.frustumCulled = false
  const coords = skirts.geometry.getAttribute('position')
  return (open: number) => {
    const angle = panel.rotation.x = open * 59 * DEG
    skirts.visible = open > 0
    let k=0
    for (const side of SIDES) for (let i=0;i<=folds;i++) {
      const t=i/folds, a=angle*t
      const x=side*(.786-(i%2)*(.079-.052*open))
      for(const radius of [.138,1.098]) {
        const z=.124-.0595*t
        coords.setXYZ(k++,x,-radius*Math.cos(a)-z*Math.sin(a),z*Math.cos(a)-radius*Math.sin(a))
      }
    }
    coords.needsUpdate = true
    skirts.geometry.computeVertexNormals()
  }
}

export function optics(root: T.Object3D, material: T.Material, gold: T.Material) {
  const assembly = group(root, 'Optical telescope', [0, vertex.y, vertex.z])
  const layout = mirrorLayout()
  const mirrors = [0, ...SIDES].map(side => {
    const pivot = group(assembly, 'Mirror mount', [side * hinge.x, 0, hinge.z])
    const frame = new Parts(), faces = new Parts()
    layout.forEach((s, i) => {
      if (side !== s.wing) return
      segment(faces, frame, s.x, s.y, i)
      border(frame, s.x, s.y, s.wing)
    })
    if (side) wingFrame(frame, side as Side)
    else backplane(frame)
    const target = frame.mesh(material, 'Backplane', pivot)
    const reflective = faces.mesh(gold, 'Beryllium', pivot)
    target.position.copy(pivot.position).negate()
    reflective.position.copy(target.position)
    return pivot
  })
  const dish = secondary(assembly, material)
  const radiator = aftRadiator(assembly,material)
  return (f: Flight) => {
    assembly.position.y = vertex.y + f.lift
    mirrors[1].rotation.y = wingAngle(-1, f)
    mirrors[2].rotation.y = wingAngle(1, f)
    radiator(f.radiator)
    return dish(f.tripod)
  }
}
