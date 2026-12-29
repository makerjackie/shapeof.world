import * as T from 'three'
import { FLOOR as H, CT_X, CT_Z, LAB_X, PHARMACY_X, PHARMACY_Z, mix, smooth, clamp, isVolume, type Story, type View } from './model'
import { sampleX } from './lab/path'
import { type V } from './geometry'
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
function destination(s: Story, t: number, parcel: T.Vector3, still: boolean) {
  const { step, p } = s
  const arc = still ? 0 : Math.sin(t * .106) * .064
  switch (step) {
    case 'lab': {
      const expand = smooth(.336, .568, p) - smooth(.761, .949, p)
      const display = smooth(.824, .982, p)
      const x = mix(sampleX(p), 2.76, display)
      return shot([LAB_X + x, H + 1.128 + .188 * display, .356 - display * .237],
        2.353 + expand * 2.312 - .588 * display, 1.744 + expand * 1.098 - .553 * display,
        .293 - p * .509, .249 + .209 * expand - .131 * display)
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
    case 'ward': return shot([6.187, 1.282 + H * 2, -.788], 4.749, 2.813, .284 + arc, .365)
    case 'theatre': return shot([-9.705, 1.688 + H * 2, -.371], 4.175, 3.067, -.322 + arc, .213)
  }
}

function closeUp(s: Story, parcel: T.Vector3): Shot | undefined {
  const level = 2 * H
  switch (s.exhibit) {
    case 'read': return shot([LAB_X - 1.853, H + 1.195, .451], 1.698, 1.271, .191, .263)
    case 'test': return shot([LAB_X + .332, H + 1.335, -.174], 3.415, 2.193, -.384, .624)
    case 'release': return shot([LAB_X + 2.76, H + 1.304, .126], 1.77, 1.172, -.162, .164)
    case 'source':
    case 'receiver':
      return shot([CT_X, H + 1.053, CT_Z + .061], 2.498, 2.233, s.exhibit === 'source' ? .325 : -.336, .214)
    case 'bed': return shot([CT_X, H + .826, CT_Z + 1.632], 3.551, 2.275, 1.042, .342)
    case 'dispenser': return shot([parcel.x, parcel.y + .131, parcel.z], 3.517, 2.3, -.198, .535)
    case 'check': return shot([PHARMACY_X + 1.948, 1.315, .836], 2.9, 2.369, -.757, .341)
    case 'vitals': return shot([5.127, level + 1.556, -1.509], 1.223, .897, .221, .119)
    case 'pump': return shot([7.364, level + 1.648, -.286], 1.292, 1.457, -.281, .181)
    case 'light': return shot([-9.475, level + 1.986, -.471], 3.286, 2.587, -.258, .069)
    case 'air': return shot([-11.632, level + 1.134, -.823], 1.954, 1.989, .382, .159)
  }
}

type Placement = { x: number; y: number; w: number; h: number }
function frameSpace(s: Story, w: number, h: number, hidden: boolean): Placement {
  const portrait = w / h < .95, low = h <= 510 && !portrait, scan = isVolume(s.step)
  if (hidden) return { x: .5, y: .49, w: portrait ? .985 : .954, h: .892 }
  if (s.exhibit) {
    if (portrait) return { x: .5, y: .361, w: .922, h: .397 }
    if (low) return { x: .309, y: .449, w: .536, h: .667 }
    return { x: .455, y: .477, w: .476, h: .614 }
  }
  if (portrait) {
    if (s.step === 'stack') return { x: .355, y: h <= 740 ? .466 : .495, w: .701, h: .351 }
    if (scan) return { x: .472, y: .506, w: .764, h: .362 }
    return { x: .5, y: .491, w: .913, h: .414 }
  }
  if (low) return scan ? { x: .565, y: .444, w: .361, h: .601 } : { x: .645, y: .446, w: .613, h: .597 }
  return scan ? { x: .55, y: .456, w: .411, h: .643 } : { x: .599, y: .446, w: .686, h: .632 }
}

export function createRig() {
  const camera = new T.PerspectiveCamera(33, 1, .047, 220)
  const aim = new T.Vector3(), goal = new T.Vector3()
  let yaw = 0, pitch = 0, distance = 0, offsetX = 0, offsetY = 0, stamp = ''
  function update(s: Story, t: number, dt: number, dimensions: V, hidden: boolean, reduced: boolean,
    box: T.Vector3, manual: boolean) {
    const [w, h] = dimensions
    const frame = frameSpace(s, w, h, hidden)
    const view = closeUp(s, box) ?? destination(s, t, box, manual || reduced)
    const a = w / h
    const target = s.camera
    const nextDistance = Math.max(view.height / frame.h, view.width / (frame.w * a)) /
      (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / target.zoom
    const nextStamp = [w, h, isVolume(s.step) ? s.step : 0].join('/')
    const k = reduced || !distance || stamp !== nextStamp || manual ? 1 : 1 - Math.exp(-dt * (s.exhibit ? 6.19 : 4.981))
    stamp = nextStamp
    // Interpolate in camera space, so a step from the room to a test tube feels like one move.
    goal.set(...view.aim)
    const subjectFollow = s.step === 'pharmacy' || s.step === 'lab'
    aim.lerp(goal, subjectFollow && distance < 18 ? Math.min(1, 2.62 * k) : k)
    const full = isVolume(s.step)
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
      const max = isVolume(s.step) ? Math.PI * 2 : 1.22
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
