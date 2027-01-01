import * as T from 'three'
import { haptic } from '~/lib/app-bridge'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { fronts, type Front, clamp, smooth, type Room } from './model'
import settings from './setting'
import { trayTravel, trayRise, napBelow } from './placement'
import type { Piece } from '~/lib/cabinet'
import type { CabinetSound } from './sound'
import type { View } from './Hand'

// The hardware was milled in situ, so the hinge is a line in the same
// elevation as the shelves. Swing around the knuckle just in front of the
// opening. Leave a short length of runner engaged at full extension.
export function hinge(setup: Room, name: Front) {
  const door = name.endsWith('Door')
  const side = name === 'leftDoor' ? -1 : 1
  const [l, r, b, t] = door ? settings[setup].doors : settings[setup].drawers[Number(name.at(-1))]
  const left = door && side === 1 ? (l + r) / 2 : l
  const right = door && side === -1 ? (l + r) / 2 : r
  const pin = new T.Vector3((side === -1 ? l : r) - side * 2.9, 0, 1.42)
  return {
    door,
    side,
    left,
    right,
    b,
    t,
    place(mesh: T.Mesh, fraction: number, insert?: T.Mesh) {
      if (!door) {
        mesh.position.z = trayTravel * fraction
        if (insert) {
          insert.visible = fraction > 0
          // A stop under the tray lifts its back only after it clears
          // the stile. The velvet and the piece turn on the same pin.
          const toe = new T.Vector3(0, t - napBelow, -21)
          insert.rotation.x = trayRise * smooth((fraction - 0.81) / 0.19)
          insert.position.copy(toe).applyQuaternion(insert.quaternion).negate().add(toe)
          insert.updateMatrix()
        }
      } else {
        mesh.rotation.y = side * fraction * 1.705
        mesh.position.copy(pin).applyQuaternion(mesh.quaternion).negate().add(pin)
      }
      mesh.updateMatrix()
    },
  }
}

type Actions = {
  pinned: () => void
  request: () => void
  backdrop: () => void
  view: () => View
  holding: () => boolean
}
type Slider = {
  insert?: T.Mesh
  mesh: T.Mesh
  frame: ReturnType<typeof hinge>
  button: HTMLButtonElement
  fraction: number
  target: number
  from: number
  started: number
  duration: number
}
type Grip = { slider: Slider; x: number; y: number; start: number; dragging: boolean; pointer: number }

export class Furniture {
  readonly foreground = new T.Scene()
  private mask = new T.MeshBasicMaterial({ colorWrite: false })
  private slots = new Map<Front, Slider>()
  private desk: T.Mesh
  private neighbour?: T.Mesh
  private trays = new Map<Piece, Slider>()
  private shadeBox = new T.Box3()
  private currentBox = new T.Box3()
  private toLamp = new T.Matrix4()
  private grip?: Grip
  private handlers = new AbortController()
  private touch = matchMedia('(hover: none) and (pointer: coarse)')
  constructor(
    private background: T.Scene,
    setup: Room,
    stock: Record<string, T.BufferGeometry>,
    material: T.ShaderMaterial,
    private area: HTMLDivElement,
    private sound: CabinetSound,
    private actions: Actions,
  ) {
    this.desk = new T.Mesh(stock.desk, material)
    background.add(this.desk)
    if (stock.neighbour) {
      this.neighbour = new T.Mesh(stock.neighbour, material)
      background.add(this.neighbour)
    }
    const depth = new T.Mesh(stock.case, this.mask)
    // Only the viewer sees this depth mask. It must never cast
    // another cabinet-shaped shadow into the moving layer.
    depth.layers.set(1)
    depth.renderOrder = -10
    this.foreground.add(depth)
    const opts = { signal: this.handlers.signal }
    for (const name of fronts) {
      const button = this.area.querySelector<HTMLButtonElement>('[data-front="' + name + '"]')!
      button.hidden = !stock[name]
      if (!stock[name]) continue
      const frame = hinge(setup, name),
        mesh = new T.Mesh(stock[name], material)
      background.add(mesh)
      const slider: Slider = { mesh, frame, button, fraction: 0, target: 0, from: 0, started: 0, duration: 0 }
      if (!frame.door) {
        const i = Number(name.at(-1))
        slider.insert = new T.Mesh(stock['insert' + i], material)
        mesh.add(slider.insert)
        slider.insert.visible = false
        this.trays.set(settings[setup].trays[i], slider)
      }
      this.slots.set(name, slider)
      button.setAttribute('aria-expanded', 'false')
      button.addEventListener(
        'click',
        (e) => {
          if (!e.detail && !this.actions.holding()) this.go(slider, 1 - slider.target)
        },
        opts,
      )
      button.addEventListener(
        'pointerdown',
        (e) => {
          if (!e.isPrimary || e.button !== 0 || this.actions.holding()) return
          this.sound.wake()
          button.setPointerCapture(e.pointerId)
          this.grip = {
            slider,
            x: e.clientX,
            y: e.clientY,
            start: slider.fraction,
            dragging: false,
            pointer: e.pointerId,
          }
        },
        opts,
      )
    }
    area.addEventListener('pointermove', this.slide, opts)
    area.addEventListener('pointerup', this.release, opts)
    area.addEventListener('pointercancel', this.release, opts)
    area.addEventListener('lostpointercapture', this.release, opts)
  }
  trayFor(id: Piece) {
    return this.trays.get(id)?.insert
  }
  shown(id: Piece) {
    const s = this.trays.get(id)
    return !s || s.fraction > 0.96
  }
  reveal(id: Piece) {
    const s = this.trays.get(id)
    if (!s) return
    s.fraction = s.target = 1
    s.frame.place(s.mesh, 1, s.insert)
    s.button.setAttribute('aria-expanded', 'true')
    this.pin(s)
  }
  private slide = (event: PointerEvent) => {
    const g = this.grip
    if (!g || event.pointerId !== g.pointer) return
    const dx = event.clientX - g.x,
      dy = event.clientY - g.y
    if (!g.dragging && Math.hypot(dx, dy) < 5) return
    const s = g.slider
    if (!g.dragging) {
      this.start(s)
      g.dragging = true
      s.duration = 0
      this.sound.play(s.frame.door ? 'hinge' : 'runner')
    }
    const w = this.actions.view().w
    const travel = s.frame.door ? clamp(w * 0.136, 55, 122) : clamp(w * 0.096, 52, 88)
    const shift = s.frame.door ? s.frame.side * dx + dy * 0.32 : dy - dx * 0.49
    s.fraction = clamp(g.start + shift / travel)
    s.frame.place(s.mesh, s.fraction, s.insert)
    this.pin(s)
    this.actions.request()
  }
  private release = (event: PointerEvent) => {
    const g = this.grip
    if (!g || event.pointerId !== g.pointer) return
    this.grip = undefined
    const s = g.slider,
      move = s.fraction - g.start
    const target =
      event.type !== 'pointerup'
        ? s.target
        : !g.dragging
          ? 1 - s.target
          : Math.abs(move) > 0.14
            ? Number(move > 0)
            : Math.round(s.fraction)
    this.go(s, target, g.dragging)
  }
  private start(s: Slider) {
    if (s.mesh.parent === this.foreground) return
    this.foreground.add(s.mesh)
    this.actions.pinned()
    this.actions.backdrop()
  }
  private go(s: Slider, to: number, dragged = false) {
    this.start(s)
    this.sound.wake()
    if (!dragged) this.sound.play(s.frame.door ? 'hinge' : 'runner')
    s.from = s.fraction
    s.started = performance.now()
    s.target = to
    s.duration = worldPrefersReducedMotion() ? 1 : Math.max(90, (s.frame.door ? 851 : 788) * Math.abs(to - s.from))
    s.button.setAttribute('aria-expanded', String(!!to))
    this.actions.request()
  }
  advance(now: number) {
    let running = false
    for (const s of this.slots.values()) {
      if (!s.duration) continue
      const t = clamp((now - s.started) / s.duration)
      s.fraction = s.from + (s.target - s.from) * smooth(t)
      s.frame.place(s.mesh, s.fraction, s.insert)
      this.pin(s)
      if (t < 1) {
        running = true
        continue
      }
      s.duration = 0
      this.background.add(s.mesh)
      this.actions.pinned()
      this.actions.backdrop()
      haptic('tap', s.target ? 0.34 : 0.58)
      this.sound.play(s.target ? 'catch' : 'shut')
    }
    return running
  }
  /** A front occupies a small part of the light's view. Even at night
   * all eight corners stay in front of the lamp. Project the box once
   * instead of filtering the moving shadow across the entire desktop. */
  shadowBounds(light: T.Matrix4, target: T.Vector4) {
    const box = this.shadeBox.makeEmpty()
    for (const { mesh } of this.slots.values()) {
      if (mesh.parent !== this.foreground) continue
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      this.toLamp.multiplyMatrices(light, mesh.matrix)
      box.union(this.currentBox.copy(mesh.geometry.boundingBox!).applyMatrix4(this.toLamp))
      const insert = mesh.children[0] as T.Mesh | undefined
      if (insert) {
        if (!insert.geometry.boundingBox) insert.geometry.computeBoundingBox()
        box.union(this.currentBox.copy(insert.geometry.boundingBox!).applyMatrix4(this.toLamp.multiply(insert.matrix)))
      }
    }
    // In shadow-map UVs, include the widest penumbra and a texel.
    const pad = 0.011
    target.set(
      0.5 + box.min.x * 0.5 - pad,
      0.5 + box.min.y * 0.5 - pad,
      0.5 + box.max.x * 0.5 + pad,
      0.5 + box.max.y * 0.5 + pad,
    )
  }
  get moving() {
    return this.foreground.children.length > 1
  }
  get opened() {
    return Array.from(this.slots)
      .filter(([, s]) => s.target === 1)
      .map(([id]) => id)
  }
  arrange() {
    for (const slider of this.slots.values()) this.pin(slider)
  }
  private pin({ frame, mesh, button }: Slider) {
    const { eye, w, total } = this.actions.view()
    const corners = new T.Box2()
    for (const u of [frame.left, frame.right])
      for (const v of [frame.b, frame.t]) {
        const q = new T.Vector3(u, v, 4).applyMatrix4(mesh.matrix).project(eye)
        corners.expandByPoint(new T.Vector2(((q.x + 1) * w) / 2, ((1 - q.y) * total) / 2))
      }
    const mid = corners.getCenter(new T.Vector2()),
      size = corners.getSize(new T.Vector2())
    // The open leaves are seen almost edge on. Keep the touch target
    // on the visible side of the viewport. A finger can still scroll
    // past a drawer by starting beside the small brass ring.
    const touch = this.touch.matches
    const hitWidth = Math.max(44, touch && !frame.door ? Math.min(73, size.x * 0.67) : size.x * 0.93)
    const pad = hitWidth / 2 + 1
    if (frame.door && mesh.rotation.y === 0) mid.x += frame.side * Math.max(0, (hitWidth - size.x) * 0.5)
    Object.assign(button.style, {
      left: clamp(mid.x, pad, w - pad) + 'px',
      top: mid.y + 'px',
      width: hitWidth + 'px',
      height: Math.max(42, size.y * 0.9) + 'px',
    })
  }
  dispose() {
    this.handlers.abort()
    this.mask.dispose()
    this.desk.removeFromParent()
    this.desk.geometry.dispose()
    this.neighbour?.removeFromParent()
    this.neighbour?.geometry.dispose()
    for (const { mesh, insert } of this.slots.values()) {
      insert?.geometry.dispose()
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
  }
}
