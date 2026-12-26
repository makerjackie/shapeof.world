import * as T from 'three'
import { createTube } from './lab'
import { createCart } from './pharmacy'
import { LAB } from './lab/path'
import { Parts, Pools, glowMap, place, Graphics, type V, ivory, steel, rail, ink, signal } from './geometry'
import { FLOOR as H, LIFT_X, LAB_X, LAB_Z, smooth, mix, clamp, followCase, durations, inCarrier, reportReceipt, type Stop } from './model'

export const PERSON = '#ffc067', SAMPLE = '#ff8076', MESSAGE = '#6effe3'
export const sampleStart: V = [-10.339, 1.108, .325]
export const sampleEnd: V = [LAB_X - 3.02, H + LAB.tubeY + .113, LAB_Z + LAB.laneZ]
export const display: V = [1.886, 1.24, -.102]
export const reportStart: V = [LAB_X + 2.78, H + 1.3, LAB_Z + .05]
export const walk: V[] = [
  [-10.534, .071, 1.542], [-10.195, .071, 1.937], [-6.7, .071, 2.103],
  [-2.63, .071, 1.975], [-1.21, .071, 1.485], [-1.099, .071, .822],
]
export const toDoctor: V[] = [
  walk[walk.length - 1], [.373, .071, 2.207], [1.345, .071, 2.112], [3.29, .071, .895],
]
export const capsule: V[] = [
  sampleStart, [-10.494, 1.418, .468], [-11.472, 1.429, .657],
  [-12.564, 1.597, .506], [-13.361, 1.827, .212],
  [-13.361, H + .543, .212], [-13.01, H + .937, .251], sampleEnd,
]
export const transmit: V[] = [
  reportStart, [LAB_X + 2.645, H + 1.377, 1.395], [-5.156, H + 1.638, 2.002],
  [-4.039, H + 1.535, 2.019], [-3.211, 3.146, 2.061],
  [-2.539, 2.573, 2.077], [1.487, 2.203, 1.911], [1.836, 1.582, .254], display,
]
export function line(path: V[]) {
  return new T.CatmullRomCurve3(path.map(v => new T.Vector3(...v)), false, 'centripetal')
}
const patientCurve = line(walk), returnCurve = line(toDoctor)
const dispatch = line(capsule.slice(0, 5)), receive = line(capsule.slice(5))
const carrier = new T.CurvePath<T.Vector3>()
carrier.add(dispatch)
carrier.add(new T.LineCurve3(dispatch.getPoint(1), receive.getPoint(0)))
carrier.add(receive)
const wire = line(transmit)
const entrance = line([
  [-.837, .071, 6.672], [-.766, .071, 3.736], [-3.805, .071, 2.37],
  [-8.442, .071, 2.18], [-10.179, .071, 2.073], walk[0],
])
const exit = line([
  toDoctor[toDoctor.length - 1], [3.114, .071, 1.686], [1.256, .071, 3.131],
  [-.658, .071, 4.523], [-.837, .071, 6.672],
])
export function movement(step: Stop, p: number) {
  const arrived = step === 'report'
  const inLab = step === 'lab'
  const fork = step === 'fork' ? p : (arrived || inLab) ? 1 : 0
  const onReturn = arrived ? smooth(.163, .879, p) : 0
  const sit = arrived ? 1 - smooth(.024, .149, p) : smooth(.896, .997, fork)
  const curve = arrived ? returnCurve : patientCurve
  const f = arrived ? onReturn : smooth(.061, .817, fork)
  const loc = curve.getPointAt(f)
  loc.z -= .459 * sit
  const dir = curve.getTangentAt(f)
  const looking = Math.atan2(dir.x, dir.z)
  const angle = arrived
    ? mix(mix(0, looking, smooth(.122, .221, p)), Math.PI, smooth(.906, 1, f))
    : mix(mix(2.878, looking, smooth(0, .083, f)), .058, smooth(.731, .889, fork))
  const travel = smooth(.29, .784, fork)
  const pod = fork < .29 ? dispatch.getPointAt(smooth(.042, .29, fork))
    : fork < .784 ? new T.Vector3(-13.361, mix(1.827, H + .543, travel), .212)
    : receive.getPointAt(smooth(.784, .972, fork))
  return {
    person: loc.setY(0), angle, sit, walking: f > .001 && f < .999,
    stride: smooth(0, .048, f) * (1 - smooth(.947, 1, f)),
    gait: f * curve.getLength() / 1.15,
    pod, fork, pulse: wire.getPointAt(smooth(.11, reportReceipt, arrived ? p : 0)),
    sent: arrived && p >= reportReceipt,
  }
}

/** Synchronise the patient, physical sample and digital record in the campus
 * view. The foreground case repeats between visits, including a walk in and out. */
export function overviewRoute(t: number, network: boolean, progress: number) {
  const clock = network ? progress * durations.network! : (t + 11.713) % 52 - 12
  const leg = followCase(clock)
  const motion = movement(leg.step, leg.p)
  const leaving = clock > 33.4
  if (clock < -1.85 || leaving) {
    const curve = leaving ? exit : entrance
    const u = leaving ? (clock - 33.4) / 6.6 : (clock + 12) / 10.15
    const v = clamp(u)
    const strength = smooth(0, .093, v) * (1 - smooth(.904, .999, v))
    const path = curve.getTangentAt(v)
    const heading = Math.atan2(path.x, path.z)
    const start = leaving ? Math.PI : Math.PI + .023
    const end = leaving ? 0 : 2.878
    const turn = (a: number, b: number, f: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f
    motion.angle = turn(turn(start, heading, smooth(0, .141, v)), end, smooth(.859, 1, v))
    motion.person = curve.getPointAt(v).setY(0)
    motion.walking = true; motion.stride = strength; motion.gait = curve.getLength() * v / 1.114
  }
  return { ...leg, motion, tracing: clock >= -1.85 && clock <= 33.4 }
}

/** A continuous line with moving highlights. No line segment is recycled as the
 * returning result; the physical sample and its electronic record diverge. */
function trace(curve: T.Curve<T.Vector3>, color: string, width: number, dotted = false) {
  const g = new T.TubeGeometry(curve, 102, width, 7, false)
  const time = { value: 0 }
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: {
      clock: time, tint: { value: new T.Color(color) }, dotted: { value: dotted ? 1 : 0 },
    },
    vertexShader: 'varying float pos; void main(){pos=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: [
      'varying float pos; uniform vec3 tint; uniform float clock; uniform float dotted;',
      'void main(){float x=fract(pos*12.-clock*1.46);',
      'if(dotted>0.5 && x<.37) discard;',
      'gl_FragColor=vec4(mix(tint,vec3(1.),pow(x,5.)),.81+.19*x);',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  })
  const mesh = new T.Mesh(g, m)
  mesh.renderOrder = 5
  return { mesh, update(t: number) { time.value = t } }
}

function spark(parent: T.Object3D, color: string, r: number) {
  const mesh = new T.Mesh(new T.SphereGeometry(r, 12, 9), new T.MeshBasicMaterial({ color }))
  const halo = new T.Sprite(new T.SpriteMaterial({
    color, map: glowMap(), opacity: .82, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }))
  halo.scale.setScalar(r * 10); halo.renderOrder = 9
  mesh.add(halo); parent.add(mesh)
  return mesh
}

export function createJourney() {
  const root = new T.Group()
  const tag = new Parts(), letters = new Graphics()
  const traveler = new T.Group()
  // Patient-facing call display mounted on the terminal at station one.
  tag.soft(rail, 0, 0, .008, .452, .232, .029, .013, 'alloy')
  tag.box(ink, 0, 0, .024, .429, .209, .008)
  tag.box('#ffbd66', -.192, 0, .03, .011, .156, .004, 'lamp')
  letters.label('A17', .012, 0, .031, .347, .18, '#ffdd98')
  tag.finish(traveler); letters.finish(traveler)
  place(root, traveler, -10.605, 1.265, -.134, -.14)
  const caseBody = new Parts()
  const sample = place(root, createTube())
  const holder = place(root, new T.Group())
  caseBody.cyl('#8fdce1', 0, 0, 0, .111, .396, 'glass', undefined, 22)
  for (const side of [-1, 1]) {
    caseBody.cyl(rail, 0, side * .197, 0, .128, .068, 'alloy', undefined, 22)
    caseBody.cyl(SAMPLE, 0, side * .164, 0, .132, .029, 'lamp', undefined, 22)
    caseBody.cyl(ink, 0, side * .235, 0, .093, .028, 'matte', undefined, 22)
    caseBody.box(ivory, side * .109, 0, 0, .023, .335, .035)
  }
  caseBody.finish(holder)
  const carrierPath = trace(carrier, SAMPLE, .023, true)
  const footPath = trace(patientCurve, PERSON, .037)
  const returnPath = trace(returnCurve, PERSON, .036)
  const data = trace(wire, MESSAGE, .04, true)
  root.add(carrierPath.mesh, footPath.mesh, returnPath.mesh, data.mesh)
  const mail = spark(root, MESSAGE, .104)
  const glow = new T.Sprite(new T.SpriteMaterial({
    color: SAMPLE, transparent: true, opacity: .46, map: glowMap(), depthTest: false,
    depthWrite: false, blending: T.AdditiveBlending,
  }))
  root.add(glow)
  const ring = new T.Mesh(new T.RingGeometry(.343, .386, 48),
    new T.MeshBasicMaterial({ color: PERSON, transparent: true, opacity: .952, side: T.DoubleSide }))
  ring.rotation.x = -Math.PI / 2; root.add(ring)
  return {
    root,
    dim() { glow.visible = false; carrierPath.mesh.visible = false },
    update(t: number, step: Stop, p: number, motion: ReturnType<typeof movement>, allRoutes = false) {
      root.visible = allRoutes || ['identity', 'fork', 'report'].includes(step)
      if (!root.visible) return
      const delivering = step === 'report', split = step === 'fork'
      const { person, pod, sent } = motion
      ring.position.copy(person); ring.position.y = .033
      ring.position.z += .335 * motion.sit
      traveler.visible = step === 'identity' || split && p < .17
      ring.scale.setScalar(1 + Math.sin(t * 2.835) * .057)
      sample.visible = !delivering && step !== 'lab'
      holder.visible = split && inCarrier(p)
      sample.position.copy(pod).y -= .113
      holder.position.copy(pod)
      glow.position.copy(pod); glow.scale.setScalar(.957 + .154 * Math.cos(t * 3))
      glow.visible = sample.visible
      carrierPath.mesh.visible = footPath.mesh.visible = split || allRoutes
      returnPath.mesh.visible = data.mesh.visible = delivering && (p < .87 || allRoutes)
      carrierPath.update(t); footPath.update(t); returnPath.update(t); data.update(t)
      mail.visible = delivering && !sent
      mail.position.copy(motion.pulse)
      if (sent) mail.position.z += .052
      mail.scale.setScalar(sent ? .396 + .13 * Math.sin(4 * t) : 1)
    },
  }
}

export function supplyPosition(p: number) {
  const floor = smooth(.332, .673, p)
  const dock = smooth(.034, .283, p), ward = smooth(.691, .951, p)
  return {
    pos: [LIFT_X - 2.997 * smooth(.8, .981, p), floor * H * 2,
      mix(-3.581, 1.304, dock) + 1.384 * smooth(.691, .846, p) - .427 * smooth(.904, 1, p)] as V,
    floor, ward, yaw: -Math.PI * .5 * smooth(.726, .86, p),
  }
}
export function createLift(chinese: boolean) {
  const root = new T.Group(), pit = new Parts(), signs = new Graphics()
  const cab = new Parts()
  // The service core has its own opening in the floor and a stock bay behind it.
  for (let f = 0; f < 3; f++) {
    const y = f * H
    for (const side of [-1, 1]) {
      pit.box(rail, LIFT_X + side * 1.101, y + H / 2, .32, .096, H, .154, 'alloy')
      pit.box(steel, LIFT_X + side * 1.127, y + H / 2, 2.344, .08, H, .123, 'alloy')
      pit.box('#9cccca', LIFT_X + side * 1.099, y + 1.541, 1.329, .066, 3.083, 2.016, 'glass')
      pit.box(rail, LIFT_X + side * .92, y + 2.864, 2.3, .375, .355, .092)
    }
    pit.box('#497983', LIFT_X, y + 3.003, 2.32, 2.108, .492, .108)
    signs.label((chinese ? '物流  ' : 'LIFT  ') + (f + 1) + 'F', LIFT_X, y + 3.001, 2.387, 1.603, .36)
    pit.box('#75afa9', LIFT_X, y - .035, -2.578, 2.374, .068, 4.834)
    pit.box('#b2cecc', LIFT_X, y - .041, 2.62, 2.451, .074, .637)
  }
  for (let k = 0; k < 4; k++) {
    pit.box(rail, LIFT_X, .17 + k * .629, -4.11, 2.091, .076, 1.126)
    for (let j = 0; j < 3; j++) {
      const x = LIFT_X - .638 + j * .623, y = .427 + k * .629
      pit.box('#c49869', x, y, -4.143, .571, .442, .843)
      pit.box('#e4c795', x, y, -3.714, .078, .439, .013)
      pit.box(ivory, x + .146, y, -3.705, .188, .139, .018)
    }
  }
  for (const s of [-1, 1]) {
    cab.box(steel, s * .988, 1.195, 0, .051, 2.39, 1.792, 'glass')
    cab.box(rail, s * .994, 1.195, -.922, .074, 2.39, .055, 'alloy')
    cab.box(rail, s * .994, 1.195, .932, .074, 2.39, .055, 'alloy')
    cab.box(signal, s * .954, 1.245, .951, .019, 2.305, .019, 'lamp')
  }
  cab.box(rail, 0, -.052, 0, 2.026, .103, 1.914)
  cab.box(steel, 0, 2.408, 0, 2.026, .094, 1.914, 'alloy')
  cab.box('#afe8e6', 0, .012, 0, 1.899, .025, 1.888, 'enamel')
  const car = cab.finish(root)
  pit.finish(root); signs.finish(root)
  const cart = place(root, createCart())
  const marks = new Pools()
  marks.add(0, .035, 0, 1.469, 1.767, '#081522')
  marks.finish(cart, true, .91)
  return {
    root, cart,
    update(p: number) {
      const { pos, yaw, floor } = supplyPosition(clamp(p))
      cart.position.set(...pos); cart.position.y += .005 + .022 * (smooth(.179, .328, p) - smooth(.693, .839, p)); cart.rotation.y = yaw
      car.position.set(LIFT_X, H * 2 * floor, 1.304)
    },
  }
}
