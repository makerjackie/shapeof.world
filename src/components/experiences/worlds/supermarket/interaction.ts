import * as THREE from 'three'
import { type Rig, wrap } from './camera'
import { AISLES, BACK, BAYS, REGISTERS, TILL_Z, clamp } from './model'
import type { Detail, MarketSession } from './tour'
import { FRUIT } from './fixtures'
import type { actors } from './crowd'
import type { MarketSound } from './sound'

export type Crowd = ReturnType<typeof actors>
type Item = { id: Detail; guest?: number; bay?: number; section?: number }
const PI = Math.PI
export function nearestBay(x: number): 0 | 1 | 2 {
  return x < (BAYS[0] + BAYS[1]) / 2 ? 0 : x < (BAYS[1] + BAYS[2]) / 2 ? 1 : 2
}

/** Analytic picking volumes avoid triangle tests on tens of thousands of
 * packages. Pointer capture keeps a drag alive when it crosses a label. */
export function attachInteraction(
  canvas: HTMLCanvasElement,
  camera: THREE.PerspectiveCamera,
  v: MarketSession,
  rig: Rig,
  audio: MarketSound,
  getCrowd: () => Crowd | null,
  moveRack: (x: number | null) => void,
  notify: () => void,
) {
  const ray = new THREE.Raycaster(),
    mouse = new THREE.Vector2()
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.95)
  const hit = new THREE.Vector3(),
    bounds = new THREE.Box3()
  const pointers = new Map<number, THREE.Vector2>()
  let moved = false,
    pan = false,
    picking = false,
    firstX = 0,
    firstY = 0
  let offset = 0,
    dragX = 0
  function point(e: PointerEvent) {
    const r = canvas.getBoundingClientRect()
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
    ray.setFromCamera(mouse, camera)
  }
  function pick(): Item | null {
    let distance = Infinity
    const best: { current: Item | null } = { current: null }
    function box(
      id: Detail,
      x: number,
      z: number,
      w: number,
      d: number,
      h: number,
      guest?: number,
      bay?: number,
      section?: number,
    ) {
      bounds.min.set(x - w / 2, 0, z - d / 2)
      bounds.max.set(x + w / 2, h, z + d / 2)
      if (!ray.ray.intersectBox(bounds, hit)) return
      const f = hit.distanceTo(camera.position)
      if (f < distance) {
        best.current = { id, guest, bay, section }
        distance = f
      }
    }
    if (v.shot === 'take' && !v.orbit) return { id: 'milk' }
    if (v.shot === 'layout') {
      for (const [i, x] of BAYS.entries()) box('milk', x, BACK, 5.04, 1.32, 2.79, undefined, i)
      if (best.current) return best.current
    }
    box('milk', v.shelfX, BACK, 4.84, 1.19, 2.83)
    box('delivery', -14.72, -9.52, 14.98, 4.54, 3.18)
    box('cooler', -0.49, -9.72, 8.33, 4.47, 3.46)
    box('bread', -9.41, -6.09, 6.27, 1.53, 2.97)
    for (const [i, [x, z]] of FRUIT.entries()) box('produce', x, z, 2.67, 1.61, 1.28, undefined, undefined, i)
    for (const [i, x] of AISLES.entries()) box('goods', x, 0, 1.14, 3.91, 2.25, undefined, undefined, i)
    const rear = BAYS.filter((x) => x !== v.shelfX)
    for (const [i, x] of rear.entries())
      box('goods', x, BACK, 4.51, 1.32, 2.62, undefined, undefined, i + AISLES.length)
    for (const [i, x] of REGISTERS.entries()) {
      box('checkout', x + 0.94, TILL_Z - 0.26, 1.1, 3.2, 2.26, undefined, undefined, i)
      box('checkout', x + 0.94, TILL_Z - 2.36, 0.63, 1.56, 1.2, undefined, undefined, i)
    }
    for (const actor of getCrowd()?.people ?? []) {
      if (actor.customer) box('guest', actor.x, actor.z, 0.57, 0.56, 1.756, actor.id)
      if (actor.cart === 'stock')
        box('cart', actor.x + Math.sin(actor.yaw) * 0.63, actor.z + Math.cos(actor.yaw) * 0.63, 1.8, 1.88, 1.8)
    }
    return best.current
  }
  function adopt() {
    if (v.orbit) return v.orbit
    const pose = rig.current
    if (!pose) return null
    const t = new THREE.Vector3(pose.x, pose.y, pose.z)
    const shift = pose.radius * Math.tan((camera.fov * PI) / 360)
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
    t.addScaledVector(right, -pose.xBias * shift * camera.aspect).addScaledVector(up, -pose.yBias * shift)
    const delta = camera.position.clone().sub(t)
    const radius = delta.length()
    v.orbit = { x: t.x, y: t.y, z: t.z, yaw: Math.atan2(delta.x, delta.z), pitch: Math.asin(delta.y / radius), radius }
    return v.orbit
  }
  function translate(dx: number, dy: number) {
    const c = adopt()
    if (!c) return
    const units = (c.radius * 2 * Math.tan((camera.fov * PI) / 360)) / Math.max(1, canvas.clientHeight)
    c.x = clamp(c.x - units * (dx * Math.cos(c.yaw) + dy * Math.sin(c.yaw)), -22, 14)
    c.z = clamp(c.z + units * (dx * Math.sin(c.yaw) - dy * Math.cos(c.yaw)), -12.1, 14)
  }
  function zoom(k: number) {
    const c = adopt()
    if (c) c.radius = clamp(c.radius * k, 0.29, 300)
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 2 && e.button !== 1) return
    point(e)
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY))
    if (pointers.size > 1) {
      moved = true
      picking = false
      moveRack(null)
      return
    }
    firstX = e.clientX
    firstY = e.clientY
    moved = false
    pan = e.button !== 0 || e.shiftKey
    const item = pick()
    picking = !pan && v.shot === 'layout' && !v.detail && item?.bay === v.plan.bay
    if (picking && ray.ray.intersectPlane(floor, hit)) {
      offset = hit.x - v.shelfX
      dragX = v.shelfX
    }
    canvas.style.cursor = 'grabbing'
  }
  function move(e: PointerEvent) {
    point(e)
    const p = pointers.get(e.pointerId)
    if (!p) {
      if (e.pointerType === 'mouse') canvas.style.cursor = pick() ? 'pointer' : 'grab'
      return
    }
    if (!moved && Math.hypot(e.clientX - firstX, e.clientY - firstY) < 4) return
    moved = true
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (pointers.size === 2) {
      const other = Array.from(pointers.values()).find((x) => x !== p)!
      const before = p.distanceTo(other)
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      if (before > 2 && after > 2) zoom(before / after)
      translate(dx * 0.5, dy * 0.5)
    } else if (picking) {
      if (ray.ray.intersectPlane(floor, hit)) {
        dragX = clamp(hit.x - offset, BAYS[0], BAYS[2])
        moveRack(dragX)
      }
    } else if (pan) translate(dx, dy)
    else {
      const c = adopt()
      if (c) {
        c.yaw = wrap(c.yaw - dx * 0.0065)
        c.pitch = clamp(c.pitch + dy * 0.0054, -0.12, 1.529)
      }
    }
    p.set(e.clientX, e.clientY)
  }
  function up(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return
    pointers.delete(e.pointerId)
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    if (pointers.size) return
    canvas.style.cursor = 'grab'
    if (e.type === 'pointerup' && !pan) {
      if (picking && moved) {
        v.change({ bay: nearestBay(dragX) })
        audio.play('place')
      } else if (!moved) {
        point(e)
        const item = pick()
        if (v.shot === 'layout' && item?.bay !== undefined && !v.detail) {
          v.change({ bay: nearestBay(BAYS[item.bay]) })
          audio.play('cart')
        } else if (item || v.detail) {
          if (v.detail === item?.id && (item?.guest ?? -1) === v.guest && (item?.section ?? 0) === v.section) v.home()
          else v.inspect(item?.id ?? null, item?.guest, item?.section)
          audio.play('tick', 0.62)
        }
      }
    }
    moveRack(null)
    picking = false
    notify()
  }
  function wheel(e: WheelEvent) {
    e.preventDefault()
    zoom(Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 0.036 : 0.0013), -0.49, 0.49)))
    notify()
  }
  const context = (e: Event) => e.preventDefault()
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('contextmenu', context)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up)
    canvas.removeEventListener('pointercancel', up)
    canvas.removeEventListener('wheel', wheel)
    canvas.removeEventListener('contextmenu', context)
  }
}
