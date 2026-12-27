import * as T from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cameraOptics, disposeDiagram, visibleOptic } from './circuits'
import { Faults } from './faults'
import { hands } from './gesture'
import { jump, testFocus } from './model'
import { Phone } from './phone'
import { glassCoat, Screen } from './screen'

afterEach(() => { vi.unstubAllGlobals() })

describe('camera inspection and return', () => {
  it('rejects empty taps, drags, cancellations, pinches and releases from a previous view', () => {
    const live = testFocus(jump({ kind: 'intro' }, true))
    const d = cameraOptics()
    d.update(live.drive, 0, 0, true, live)
    d.group.updateMatrixWorld(true)
    const centre = d.anchors!.magnet
    const camera = new T.PerspectiveCamera(45, 1, .1, 50)
    camera.position.copy(centre); camera.position.z -= 4
    camera.lookAt(centre); camera.updateMatrixWorld(true)
    const el = Object.assign(new EventTarget(), {
      setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    }) as unknown as HTMLCanvasElement
    const demo = vi.fn(), phone = new Phone()
    const dispose = hands(el, live, camera, phone, {
      stop() {}, change() {}, focus() {}, draw() {}, visit() {}, diagnose() {},
      mine: () => undefined, demo,
      lens: ray => { live.probe = visibleOptic(ray, d.group) },
    })
    const send = (type: string, x = 50, y = 50, id = 1) => {
      el.dispatchEvent(Object.assign(new Event(type), { button: 0, pointerId: id, clientX: x, clientY: y }))
    }
    for (let x = 5; x < 100; x += 10) {
      send('pointerdown', x, 1); send('pointerup', x, 1)
      expect(live.probe).toBeNull()
    }
    send('pointerdown'); send('pointermove', 56); send('pointerup')
    send('pointerdown', 56); send('pointerup')
    send('pointerdown'); send('pointercancel'); send('pointerup')
    send('pointerdown'); send('lostpointercapture'); send('pointerup')
    send('pointerdown'); send('pointerdown', 65, 50, 2)
    send('pointerup', 65, 50, 2); send('pointerup')
    live.af = 'in'; send('pointerdown'); live.af = 'out'; send('pointerup')
    expect(live.probe).toBeNull()
    send('pointerdown'); send('pointerup')
    expect(live.probe).toBe('magnet')
    for (const key of ['Enter', ' ']) el.dispatchEvent(Object.assign(new Event('keydown'), { key }))
    expect(demo).not.toHaveBeenCalled()
    expect(live).toMatchObject({ af: 'out', tried: false })
    dispose()
    live.probe = null
    send('pointerdown'); send('pointerup')
    expect(live.probe).toBeNull()
    disposeDiagram(d.group); phone.dispose()
  })

  it('returns to the missed call without extracting twice, and keeps ring pauses with reduced motion', () => {
    // Only the screen bitmap is omitted. Exercise the real particle, vibration
    // and ringtone state without fetching the handset or opening a GPU context.
    vi.stubGlobal('document', { createElement: () => ({}) })
    const phone = new Phone(), screen = new Screen(), glass = glassCoat(null)
    screen.draw = () => {}
    for (const id of ['mass', 'speakercone'] as const) {
      phone.parts[id] = { mesh: new T.Mesh(), middle: new T.Vector3(), size: new T.Vector3() }
    }
    const effects = new Faults(phone, screen, glass, null, {
      caller: '', calling: '', missed: '', lost: '', charging: '', stopped: '',
    })
    const at = new T.Vector3()
    const step = (dt: number, gone: boolean, still: boolean) => effects.step(dt, 'nd', gone, at, at, at, 80, still)
    step(.02, false, true)
    expect(effects.heard.ring).toBe(true)
    step(2.2, false, true)
    expect(effects.heard.ring).toBe(false)
    expect(phone.parts.mass.mesh.position.x).toBe(0)
    step(.02, true, true)
    expect(effects.heard.pull).toBe(1)
    for (let i = 0; i < 3; i++) {
      effects.rest()
      effects.restoreMissedCall()
      step(.02, true, false)
      expect(effects.out).toBe(1)
      expect(effects.heard).toMatchObject({ pull: 1, ring: false })
    }
    effects.rest(); step(.02, false, false)
    expect(effects.out).toBe(0)
    expect(effects.heard.ring).toBe(true)
    effects.dispose(); screen.dispose(); glass.dispose(); phone.dispose()
  })
})
