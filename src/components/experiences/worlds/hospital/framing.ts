import * as T from 'three'
import { FLOOR as H, CT_X, CT_Z, LAB_X, PHARMACY_X, PHARMACY_Z, mix, smooth, clamp, wide, isExperiment, isVolume, type Story, type View } from './model'
import { LAB, sampleX } from './lab/path'
import { type V } from './geometry'
import { type movement, supplyPosition } from './routes'
import { sliceY } from './imaging/layers'

type Shot = {
  aim: V
  width: number
  height: number
  yaw: number
  pitch: number
}
const shot = (aim: V, width: number, height: number, yaw = 0, pitch = .19): Shot => ({ aim, width, height, yaw, pitch })

/** Each destination is expressed in metres and a projected footprint. It never depends on
 * the previous destination, so a shared link, a chapter jump and Next all frame alike. */
function destination(s: Story, t: number, patient: ReturnType<typeof movement>, parcel: T.Vector3, still: boolean) {
  const { step, p } = s
  const arc = still ? 0 : Math.sin(t * .106) * .064
  switch (step) {
    case 'hospital': return shot([-.38, 7.18, 1.131], 33.48, 21.73, -.385 + arc, .239)
    case 'identity': return shot([-10.61, 1.2, .396], 3.691, 2.166, .421 + arc, .231)
    case 'fork': {
      const person = patient.person
      const pod = patient.pod
      if (s.focus === 'person') return shot([person.x, 1.074 - .219 * patient.sit, person.z], 4.802, 3.642, .422 + arc, .259)
      if (s.focus === 'pod') return shot([pod.x, pod.y, pod.z], 3.025, 2.657, mix(-.554, .187, smooth(.115, .318, p)) + arc, .097)
      return shot([-7.496, 3.151, .958], 15.587, 8.487, -.121 + arc, .117)
    }
    case 'lab': {
      const expand = smooth(.336, .568, p) - smooth(.761, .949, p)
      const display = smooth(.824, .982, p)
      const x = mix(sampleX(p), 2.76, display)
      return shot([LAB_X + x, H + 1.128 + .188 * display, .356 - display * .237],
        2.353 + expand * 2.312 - .588 * display, 1.744 + expand * 1.098 - .553 * display,
        .293 - p * .509, .249 + .209 * expand - .131 * display)
    }
    case 'timeline':
    case 'report': {
      const fly = smooth(.04, .74, p), focus = smooth(.542, .997, p)
      const x = mix(-4.061, 2.563, fly)
      return shot([x, mix(3.225, 1.209, fly), .867 - .853 * focus],
        mix(13.003, 2.709, focus), mix(7.668, 2.119, focus), mix(-.099, -.168, focus), .171 + focus * .077)
    }
    case 'ct':
      return shot([CT_X, H + 1.018, CT_Z + .663 - .366 * p], 4.368 - .746 * p, 3.131 - .347 * p,
        .624 - .355 * p + arc, .319 - .106 * p)
    case 'projections':
      return shot([0, 0, 0], 5.55, 5.286, .066 + arc, 1.086)
    case 'stack': {
      const k = smooth(0, .928, p)
      return shot([0, sliceY(s.layer) * (1 - k), 0], 3.991, 3.075 + k * 1.011, .072 + .458 * k + arc, -1.209 + 1.465 * k)
    }
    case 'pharmacy': {
      const follow = smooth(.087, .315, p), hand = smooth(.572, .872, p)
      return shot([
        mix(PHARMACY_X - .465, parcel.x, follow), mix(1.439, parcel.y + .125, follow), mix(PHARMACY_Z - .368, parcel.z, follow),
      ], mix(7.048, 3.713, follow) - hand * .917, mix(3.671, 2.18, follow) - .188 * hand,
      .142 - .862 * hand, .316 + .199 * follow + .151 * hand)
    }
    case 'supply': {
      const { pos } = supplyPosition(p)
      const dock = smooth(0, .34, p)
      const end = smooth(.671, .963, p)
      return shot([pos[0] - .239, pos[1] + .981, pos[2]],
        3.578 + dock * 1.098 - .856 * end, 2.67 + dock * .877 - .758 * end,
        .036 + .052 * dock - .576 * end, .109 + .078 * dock + .092 * end)
    }
    case 'ward': return shot([6.187, 1.282 + H * 2, -.788], 4.749, 2.813, .284 + arc, .365)
    case 'theatre': return shot([-9.705, 1.688 + H * 2, -.371], 4.175, 3.067, -.322 + arc, .213)
    case 'load': case 'capacity': return shot([-.137, 3.475, 1.246], 30.92, 10.851, -.051 + arc * .5, .149)
    case 'network': return shot([.059, 7.093, 1.161], 33.011, 20.735, .334 + arc, .247)
  }
}

function closeUp(s: Story, patient: ReturnType<typeof movement>, parcel: T.Vector3): Shot | undefined {
  const level = 2 * H
  switch (s.exhibit) {
    case 'tube': return shot(patient.pod.toArray(), .683, .489, .438, .258)
    case 'order': {
      const seat = patient.sit > .44
      return shot([patient.person.x, .959 - patient.sit * .25, patient.person.z],
        2.562, 2.174, seat ? .407 : 1.147, .221)
    }
    case 'carrier': return shot(patient.pod.toArray(), 1.72, 1.17, .229, .088)
    case 'read': return shot([LAB_X - 1.853, H + 1.195, .451], 1.698, 1.271, .191, .263)
    case 'test': return shot([LAB_X + .332, H + 1.335, -.174], 3.415, 2.193, -.384, .624)
    case 'release': return shot([LAB_X + 2.76, H + 1.304, .126], 1.77, 1.172, -.162, .164)
    case 'data': return shot([1.886, 1.225, -.15], 1.337, .886, -.156, .086)
    case 'source':
    case 'receiver':
      return shot([CT_X, H + 1.053, CT_Z + .061], 2.498, 2.233, s.exhibit === 'source' ? .325 : -.336, .214)
    case 'bed': return shot([CT_X, H + .826, CT_Z + 1.632], 3.551, 2.275, 1.042, .342)
    case 'dispenser': return shot([parcel.x, parcel.y + .131, parcel.z], 3.517, 2.3, -.198, .535)
    case 'check': return shot([PHARMACY_X + 1.948, 1.315, .836], 2.9, 2.369, -.757, .341)
    case 'robot': {
      const { pos } = supplyPosition(s.p)
      return shot([pos[0], pos[1] + .686, pos[2]], 2.275, 1.951, -.188, .226)
    }
    case 'lift': return shot([13.753, H * 1.395, 1.511], 5.059, 10.991, -.167, .109)
    case 'vitals': return shot([5.127, level + 1.556, -1.509], 1.223, .897, .221, .119)
    case 'pump': return shot([7.364, level + 1.648, -.286], 1.292, 1.457, -.281, .181)
    case 'light': return shot([-9.475, level + 1.986, -.471], 3.286, 2.587, -.258, .069)
    case 'air': return shot([-11.632, level + 1.134, -.823], 1.954, 1.989, .382, .159)
  }
}

type Placement = { x: number; y: number; w: number; h: number }
function frameSpace(s: Story, w: number, h: number, hidden: boolean, tracing: boolean): Placement {
  const portrait = w / h < .95, low = h <= 510 && !portrait
  const all = wide(s.step), scan = isVolume(s.step), measure = isExperiment(s.step)
  if (hidden) return { x: .5, y: .49, w: portrait ? .985 : .954, h: .892 }
  if (tracing) {
    if (low) return { x: .739, y: .453, w: .439, h: .582 }
    if (portrait || w <= 720) return { x: .5, y: h < 690 ? .445 : .46, w: .907, h: .315 }
    return { x: .681, y: .429, w: .568, h: .564 }
  }
  if (s.exhibit && !measure) {
    if (portrait) return { x: .5, y: .361, w: .922, h: .397 }
    if (low) return { x: .309, y: .449, w: .536, h: .667 }
    return { x: .455, y: .477, w: .476, h: .614 }
  }
  if (portrait) {
    if (s.step === 'stack') return { x: .355, y: h <= 740 ? .466 : .495, w: .701, h: .351 }
    if (scan) return { x: .472, y: .506, w: .764, h: .362 }
    if (measure) return { x: .499, y: .47, w: .972, h: .318 }
    return { x: .5, y: all ? .516 : .491, w: all ? .964 : .913, h: all ? .522 : .414 }
  }
  if (low) {
    if (scan) return { x: .565, y: .444, w: .361, h: .601 }
    return { x: .645, y: all ? .46 : .446, w: .613, h: all ? .721 : .597 }
  }
  if (scan) return { x: .55, y: .456, w: .411, h: .643 }
  if (measure) return { x: .627, y: .468, w: .679, h: .572 }
  if (all) return { x: .651, y: .45, w: .66, h: .734 }
  return { x: .599, y: .446, w: .686, h: .632 }
}

export function createRig() {
  const camera = new T.PerspectiveCamera(33, 1, .047, 220)
  const aim = new T.Vector3(), goal = new T.Vector3()
  let yaw = 0, pitch = 0, distance = 0, offsetX = 0, offsetY = 0, stamp = ''
  function update(s: Story, t: number, dt: number, dimensions: V, hidden: boolean, reduced: boolean,
    patient: ReturnType<typeof movement>, box: T.Vector3, manual: boolean, tracing = false) {
    const [w, h] = dimensions
    const frame = frameSpace(s, w, h, hidden, tracing)
    const view = tracing && s.step === 'lab' && s.p === LAB.depart
      ? shot([LAB_X - 1.33, H + 1.106, .422], 2.16, 1.03, .15, .196)
      : tracing && s.step === 'lab' && s.p >= LAB.parked
        ? shot([LAB_X + 2.59, H + 1.238, .145], 2.494, 1.376, -.162, .164)
        : closeUp(s, patient, box) ?? destination(s, t, patient, box, manual || reduced)
    const a = w / h
    const target = s.camera
    const nextDistance = Math.max(view.height / frame.h, view.width / (frame.w * a)) /
      (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / target.zoom
    const nextStamp = [w, h, isVolume(s.step) ? s.step : 0].join('/')
    const k = reduced || !distance || stamp !== nextStamp || manual ? 1 : 1 - Math.exp(-dt * (s.exhibit ? 6.19 : 4.981))
    stamp = nextStamp
    // Interpolate in camera space. Scale changes from a city block to a test tube
    // should feel like a continuous dolly, with no cut through the ceiling.
    goal.set(...view.aim)
    const subjectFollow = s.focus !== 'both' || s.step === 'supply' || s.step === 'pharmacy' || s.step === 'lab'
    aim.lerp(goal, subjectFollow && distance < 18 ? Math.min(1, 2.62 * k) : k)
    const full = wide(s.step) || isVolume(s.step)
    // A full orbit can leave any number of turns in the rig, even on entering a close-up.
    const dy = view.yaw + target.yaw - yaw
    yaw += Math.atan2(Math.sin(dy), Math.cos(dy)) * k
    pitch = mix(pitch, clamp(view.pitch + target.pitch, s.step === 'stack' ? -1.417 : full ? -.14 : -.067, full ? 1.49 : 1.122), k)
    distance = mix(distance, nextDistance, k)
    offsetX = mix(offsetX, frame.x + target.panX - .5, k)
    offsetY = mix(offsetY, frame.y + target.panY - .5, k)
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(distance).add(aim)
    camera.near = clamp(distance * .012, .031, .539)
    camera.far = Math.max(184, distance + 170)
    camera.setViewOffset(w, h, -offsetX * w, -offsetY * h, w, h)
    camera.lookAt(aim)
    camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    return distance
  }
  return { camera, update }
}

export function bindOrbit(canvas: HTMLCanvasElement, current: () => Story, steer: (view: View) => void,
  jump: (x: number, y: number) => void, reset: () => void) {
  const pointers = new Map<number, [number, number]>()
  let held = false, travel = 0
  function down(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 2) return
    if (!pointers.size) { held = true; travel = 0 }
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
  }
  function move(e: PointerEvent) {
    const a = pointers.get(e.pointerId)
    if (!a || !held) return
    const s = current(), view = { ...s.camera }
    const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)?.[1]
    const dx = e.clientX - a[0], dy = e.clientY - a[1]
    travel += Math.hypot(dx, dy)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (travel < 3 && !other) return
    if (other || e.shiftKey || e.buttons === 2) {
      if (other) {
        const dist = Math.hypot(a[0] - other[0], a[1] - other[1])
        const delta = Math.hypot(e.clientX - other[0], e.clientY - other[1])
        view.zoom = clamp(view.zoom * delta / Math.max(dist, 3), .45, 5.2)
      }
      const scale = other ? .5 : 1
      view.panX = clamp(view.panX + dx / canvas.clientWidth * scale, -.45, .45)
      view.panY = clamp(view.panY + dy / canvas.clientHeight * scale, -.38, .38)
    } else {
      const max = wide(s.step) || isVolume(s.step) ? Math.PI * 2 : 1.22
      const size = Math.max(265, Math.min(canvas.clientWidth, canvas.clientHeight))
      view.yaw = clamp(view.yaw - dx / size * 3.221, -max, max)
      view.pitch = clamp(view.pitch + dy / size * 2.651, -1.298, 1.37)
    }
    steer(view)
  }
  function up(e: PointerEvent) {
    if (pointers.size === 1 && pointers.has(e.pointerId) && travel < 4 && e.type === 'pointerup' && e.button === 0) {
      const box = canvas.getBoundingClientRect()
      jump(e.clientX - box.left, e.clientY - box.top)
    }
    if (pointers.size > 1) travel = 20
    pointers.delete(e.pointerId)
    if (!pointers.size) held = false
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    const v = current().camera
    const zoom = v.zoom * Math.exp(-clamp(e.deltaY, -190, 190) * .00197)
    steer({ ...v, zoom: clamp(zoom, .45, 5.2) })
  }
  const stop = (e: Event) => e.preventDefault()
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('lostpointercapture', up)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('contextmenu', stop)
  canvas.addEventListener('dblclick', reset)
  return () => {
    canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up)
    canvas.removeEventListener('lostpointercapture', up); canvas.removeEventListener('wheel', wheel)
    canvas.removeEventListener('contextmenu', stop); canvas.removeEventListener('dblclick', reset)
  }
}
