import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { advance, beijing, coasting, diveCamera, eyeAt, navigate, normalAt, orbitAt, radius, rulerKm, shanghai, shieldKm, startHeight } from './orbit'

const viewports = [[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375]] as const
const eye = new Vector3(0, 9, 0)
const centre = new Vector3(0, -radius, 0)

function view(width: number, height: number, progress: number, turn = 0) {
  const camera = new PerspectiveCamera(34, width / height, 0.05, 20000)
  // Locked to the original first shot's offsets, independent of React.
  const room = width / height < 0.9 ? { x: 0.5, y: 0.55 }
    : height <= 510 ? { x: 0.68, y: 0.5 } : { x: 0.66, y: 0.48 }
  const pose = diveCamera({ ...orbitAt(progress), turn }, camera, width, height, room)
  camera.fov = pose.fov
  camera.setViewOffset(width, height, -pose.shiftX, -pose.shiftY, width, height)
  camera.updateMatrixWorld()
  return { camera, room }
}

describe('the globe and the cloud shield', () => {
  it('uses the same east/up/south frame as the local satellite atlas', () => {
    expect(normalAt(...eyeAt).distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-12)
    expect(normalAt(eyeAt[0], eyeAt[1] + 1).x).toBeGreaterThan(0)
    expect(normalAt(eyeAt[0] + 1, eyeAt[1]).z).toBeLessThan(0)
  })

  it('measures a great circle and a separate equal-area diameter', () => {
    expect(rulerKm).toBeCloseTo(1072.38317, 5)
    expect(shieldKm).toBeCloseTo(901.130, 3)
    expect(Math.round(shieldKm / 100) * 100).toBe(900)
    expect(shieldKm / rulerKm).toBeCloseTo(0.840, 3)
    const from = beijing.clone().add(shanghai).normalize()
    for (const to of [normalAt(...eyeAt), normalAt(-3, 132), normalAt(60, 89)]) {
      const move = new Quaternion().setFromUnitVectors(from, to)
      const a = beijing.clone().applyQuaternion(move), b = shanghai.clone().applyQuaternion(move)
      expect(a.angleTo(b) * radius).toBeCloseTo(rulerKm, 8)
      expect(a.add(b).normalize().distanceTo(to)).toBeLessThan(1e-12)
    }
  })

  it.each(viewports)('fits the whole disc at 20,000 km in %i × %i, including a turn', (width, height) => {
    for (const turn of [-0.30, 0, 0.30]) {
      const { camera } = view(width, height, 0, turn)
      const d = camera.position.distanceTo(centre)
      expect(d - radius).toBeCloseTo(startHeight, 8)
      const c = centre.clone().project(camera)
      const span = radius / Math.sqrt(d*d-radius*radius) / Math.tan(camera.fov * Math.PI / 360)
      expect(Math.abs(c.x) + span * height / width).toBeLessThan(1)
      expect(Math.abs(c.y) + span).toBeLessThan(1)
      if (width === 1440) expect(span).toBeCloseTo(0.78, 5)
      // The most distant visible normal stays inside the 1.16 Lambert disc.
      const angle = camera.position.clone().sub(centre).angleTo(normalAt(...eyeAt)) + Math.acos(radius/d)
      expect(Math.sqrt(1-Math.cos(angle))).toBeLessThan(1.16)
    }
  })

  it.each(viewports)('keeps the eye in frame, descends continuously and matches the original view at %i × %i', (width, height) => {
    let last = view(width, height, 0).camera
    for (let i = 1; i <= 240; i++) {
      const { camera } = view(width, height, i/240)
      const point = eye.clone().project(camera)
      expect(Math.abs(point.x)).toBeLessThan(0.5)
      expect(Math.abs(point.y)).toBeLessThan(0.35)
      expect(camera.position.distanceTo(centre)).toBeLessThan(last.position.distanceTo(centre))
      expect(camera.quaternion.angleTo(last.quaternion)).toBeLessThan(0.04)
      last = camera
    }
    const upright = width/height < 0.9
    const pitch = upright ? 0.53 : 0.35, yaw = 1.024
    const original = new PerspectiveCamera()
    original.position.set(Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch))
      .multiplyScalar(upright ? 526 : 421).add(eye)
    original.lookAt(eye)
    // In particular, a late horizontal flick must not restart the
    // stationary renderer's accumulation on the frame after release.
    for (const turn of [-0.3, 0, 0.131, 0.3]) {
      expect(view(width, height, 1, turn).camera.position.equals(original.position)).toBe(true)
    }
    expect(last.quaternion.angleTo(original.quaternion)).toBeLessThan(1e-7)
    expect(last.fov).toBeCloseTo(34, 9)
    const { room } = view(width, height, 1)
    const mark = eye.clone().project(last)
    expect((mark.x + 1)/2).toBeCloseTo(room.x, 8)
    expect((1 - mark.y)/2).toBeCloseTo(room.y, 8)
  })

  it.each(viewports)('follows the southeast arm through the roll at %i × %i', (width, height) => {
    // East, south and approximate cloud height (km) in the satellite
    // atlas, then how far into the approach that point should remain.
    const points = [[415, 65, 13, 0.65], [300, 45, 11, 0.75], [165, 61, 15, 1]]
    for (const [east, south, heightKm, until] of points) {
      const y = Math.sqrt((radius + heightKm) ** 2 - east ** 2 - south ** 2) - radius
      const marker = new Vector3(east, y, south)
      for (let i = 40; i <= until * 100; i++) {
        const { camera } = view(width, height, i / 100)
        const p = marker.clone().project(camera)
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(1)
        expect(p.z).toBeLessThan(1)
      }
    }
  })

  it('absorbs the last wheel ticks at the landing and lets the next zoom through', () => {
    const canvas = document.createElement('canvas')
    const trip = orbitAt(0.8)
    const remove = navigate(canvas, trip, false)
    const event = new WheelEvent('wheel', { deltaY: 120, cancelable: true })
    canvas.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(trip.at).toBe(1)
    const tick = (ms: number, deltaY: number) => {
      const e = new WheelEvent('wheel', { deltaY })
      Object.defineProperty(e, 'timeStamp', { value: event.timeStamp + ms })
      return coasting(trip, e)
    }
    expect(tick(40, 48)).toBe(true)
    expect(tick(130, 24)).toBe(true)
    expect(tick(200, 5)).toBe(true)
    expect(tick(440, 90)).toBe(false)
    canvas.dispatchEvent(event)
    expect(tick(10, -48)).toBe(false)
    remove()
  })

  it('reverses the first shot with the left arrow, leaving focused inputs alone', () => {
    const stage = document.createElement('div')
    const canvas = document.createElement('canvas'), field = document.createElement('input')
    stage.className = 'experience-stage'
    stage.appendChild(canvas)
    stage.appendChild(field)
    document.body.appendChild(stage)
    const trip = orbitAt(0.4)
    trip.auto = 1
    const remove = navigate(canvas, trip, false)
    try {
      const left = () => new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })
      field.dispatchEvent(left())
      expect(trip.auto).toBe(1)
      document.body.dispatchEvent(left())
      expect(trip.auto).toBe(-1)
      advance(trip, 0.8, false)
      expect(trip.at).toBe(0)
      expect(trip.auto).toBe(0)
    } finally {
      remove()
      stage.remove()
    }
  })

  it('keeps the initial globe while the hand is down in reduced motion', () => {
    const canvas = document.createElement('canvas')
    canvas.setPointerCapture = () => {}
    const trip = orbitAt(0)
    const remove = navigate(canvas, trip, true)
    const send = (type: string, y: number) => canvas.dispatchEvent(new MouseEvent(type, { clientX: 200, clientY: y }))
    send('pointerdown', 480)
    send('pointermove', 260)
    expect(advance(trip, 0.04, true)).toBe(false)
    expect(trip.at).toBe(0)
    send('pointerup', 260)
    expect(advance(trip, 0.04, true)).toBe(true)
    expect(trip.at).toBe(1)
    remove()
  })

  it.each([30, 60, 90, 120])('takes 2.8 seconds on Next, with shorter jumps and return at %i fps', fps => {
    const trip = orbitAt(0)
    const frames = Math.round(fps * 2.8)
    trip.auto = 1
    for (let i = 1; i < frames; i++) expect(advance(trip, 1 / fps, false)).toBe(false)
    expect(advance(trip, 1 / fps, false)).toBe(true)
    expect(trip.at).toBe(1)
    trip.auto = -1
    for (let i = 0; i < fps * 1.6; i++) advance(trip, 1 / fps, false)
    expect(trip.at).toBe(0)
    trip.auto = 'jump'
    expect(advance(trip, 1.6, false)).toBe(true)
  })

  it('holds a manual stop, retraces the same shot, and skips the dive for reduced motion', () => {
    const trip = orbitAt(0)
    trip.auto = 1
    advance(trip, 0.6, false)
    const at = trip.at
    trip.auto = 0
    trip.turn = 0.24
    advance(trip, 2, false)
    expect(trip.at).toBe(at)
    expect(trip.turn).toBeLessThan(0.001)
    trip.auto = 1
    advance(trip, 0.5, false)
    trip.auto = -1
    advance(trip, 0.5 * 1.6 / 2.8, false)
    expect(trip.at).toBeCloseTo(at, 12)
    trip.auto = 1
    expect(advance(trip, 0.001, true)).toBe(true)
    expect(trip.at).toBe(1)
    trip.auto = -1
    expect(advance(trip, 0.001, true)).toBe(false)
    expect(trip.at).toBe(0)
  })
})
