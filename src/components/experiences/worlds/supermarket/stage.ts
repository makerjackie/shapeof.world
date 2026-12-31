import * as THREE from 'three'
import { createCartons } from './cartons'
import { RACK, createCold } from './cold'
import { createHall } from './hall'
import { makeMilk } from './milk'
import { LANES, clamp, mix, smooth } from './model'
import { FLOOR, createShelf, laneX } from './shelf'
import type { MarketSound } from './sound'
import type { Shop, StepId } from './story'
import { strain } from '~/lib/frame-pace'

type Lens = { eye: THREE.Vector3; look: THREE.Vector3; fov: number; sx: number; sy: number }
/** Look at `look` from this direction, near enough that w × h metres fill the free part of the screen. */
type Shot = { look: [number, number, number]; yaw: number; pitch: number; fov: number; fit: [number, number]; area: [number, number, number, number] }

/** Left, top, right, bottom of the free part of the screen, as fractions. */
function shotFor(step: StepId, width: number, height: number): Shot {
  const tall = width / height < 0.9, low = !tall && height < 510
  const side = low ? 0.36 : 0.33, short = tall && height < 700
  if (step === 'open') return tall
    ? { look: [0, 0.1, 0], yaw: -0.2, pitch: 0.1, fov: 27, fit: [0.98, 0.52], area: [0.02, short ? 0.39 : 0.32, 0.98, 0.86] }
    : { look: [0, 0.112, 0], yaw: -0.34, pitch: 0.1, fov: 27, fit: [0.9, low ? 0.36 : 0.44], area: [low ? 0.38 : 0.4, 0.12, 0.985, low ? 0.8 : 0.84] }
  if (step === 'behind') return tall
    ? { look: [0, 0, RACK], yaw: 0, pitch: 0, fov: 56, fit: [1.7, 2.1], area: [0, 0.3, 1, 0.88] }
    : { look: [0, -0.06, RACK], yaw: 0, pitch: 0, fov: 42, fit: [2.6, 1.9], area: [low ? 0.34 : 0.26, low ? 0.2 : 0.13, 0.98, 0.86] }
  if (step === 'store') return tall
    ? { look: [0, 1, -5], yaw: -0.17, pitch: 0.23, fov: 40, fit: [4.2, 6], area: [0, 0.3, 1, 0.9] }
    : { look: [0, 1.1, -5], yaw: -0.17, pitch: 0.2, fov: 34, fit: [11, 4.6], area: [0, 0.24, 1, 0.94] }
  return tall
    ? { look: [0, -0.1, 0], yaw: 0, pitch: 0.09, fov: 26, fit: [0.98, 0.84], area: [0.02, short ? 0.35 : 0.31, 0.98, short ? 0.76 : 0.79] }
    : { look: [0.24, 0.13, 0], yaw: -0.1, pitch: 0.11, fov: 26, fit: [1.5, low ? 0.4 : 0.5], area: [side, 0.12, 0.985, low ? 0.74 : 0.76] }
}

function lensFor(shot: Shot, width: number, height: number, turn: Orbit): Lens {
  const [l, t, r, b] = shot.area, half = Math.tan((shot.fov * Math.PI) / 360)
  const radius = Math.max(shot.fit[1] / (2 * half * (b - t)), shot.fit[0] / (2 * half * (width / height) * (r - l))) * turn.zoom
  const yaw = shot.yaw + turn.yaw, pitch = shot.pitch + turn.pitch
  const look = new THREE.Vector3(...shot.look)
  const eye = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(radius).add(look)
  return { eye, look, fov: shot.fov, sx: l + r - 1, sy: 1 - (t + b) }
}

type Orbit = { yaw: number; pitch: number; zoom: number }
const ahead = (): Orbit => ({ yaw: 0, pitch: 0, zoom: 1 })

/** A room of soft boxes for the shine on coated card and enamel. */
function softbox(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene()
  room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 8, 10), new THREE.MeshBasicMaterial({ color: '#cfc6b6', side: THREE.BackSide })))
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e6').multiplyScalar(5) })
  for (const x of [-3, 0, 3]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 8), lamp)
    strip.position.set(x, 3.8, 0)
    room.add(strip)
  }
  const pmrem = new THREE.PMREMGenerator(renderer), target = pmrem.fromScene(room, 0.03)
  pmrem.dispose()
  room.traverse(o => o instanceof THREE.Mesh && (o.geometry.dispose(), (o.material as THREE.Material).dispose()))
  return target
}

export type Marks = { trips: HTMLElement | null; missed: HTMLElement | null; slot: HTMLElement | null }

export function createScene(canvas: HTMLCanvasElement, shop: Shop, en: boolean, audio: MarketSound, notify: () => void, marks: () => Marks) {
  const small = Math.min(innerWidth, innerHeight) < 520
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const camera = new THREE.PerspectiveCamera(30, 1, 0.02, 90)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#f5f1e8')
  const sky = softbox(renderer)
  scene.environment = sky.texture
  scene.environmentIntensity = 0.38
  scene.add(new THREE.HemisphereLight('#fffdf8', '#d6cbb8', 1.15))
  const key = new THREE.DirectionalLight('#fff5e6', 2.25)
  key.position.set(-1.0, 1.75, 2.9)
  key.castShadow = true
  key.shadow.mapSize.setScalar(2048)
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, bottom: -1.3, top: 1.6, near: 1.5, far: 5.5 })
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.004
  key.shadow.radius = 3.2
  key.shadow.intensity = 0.62
  scene.add(key, key.target)

  const milk = makeMilk(en)
  const shelf = createShelf(en), cartons = createCartons(milk.close, milk.material), cold = createCold(milk.far, milk.material)
  scene.add(shelf.group, cartons.mesh, cold.group)
  // The shop floor is only built when somebody gets there.
  let hall: ReturnType<typeof createHall> | null = null

  let width = 0, height = 0, dpr = 0, quality = 1
  let from: Lens | null = null, to: Lens | null = null, lens: Lens | null = null, travel = 1, length = 1.2, through = false
  let step: StepId | null = null, turn = ahead(), wish = ahead(), idle = 0, frames = 0, span = 0, lastText = 0, last = ''

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return false
    const next = Math.min(devicePixelRatio || 1, small ? 2 : 1.75, Math.sqrt((small ? 1.5e6 : 3e6) / (w * h))) * quality
    if (w === width && h === height && next === dpr) return false
    width = w
    height = h
    dpr = next
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    from = null
    return true
  }

  function aim(dt: number, still: boolean) {
    const moved = step !== shop.step
    if (moved) {
      // Between the shelf and the room behind it the camera goes through the empty shelf.
      through = (step === 'behind') !== (shop.step === 'behind') && step !== null && step !== 'store' && shop.step !== 'store'
      from = lens && step !== null ? lens : null
      length = through ? 2.1 : 1.25
      travel = from && !still ? 0 : 1
      if ((step === 'store') !== (shop.step === 'store')) {
        from = null
        travel = still || step === null ? 1 : 0
        length = 1.9
      }
      step = shop.step
      turn = ahead()
      wish = ahead()
    }
    const ease = still ? 1 : Math.min(1, dt * 10)
    for (const k of ['yaw', 'pitch', 'zoom'] as const) turn[k] = Math.abs(wish[k] - turn[k]) < 0.0004 ? wish[k] : mix(turn[k], wish[k], ease)
    to = lensFor(shotFor(shop.step, width, height), width, height, turn)
    if (travel < 1) travel = Math.min(1, travel + dt / length)
    const k = through ? smooth(travel) : 1 - (1 - travel) ** 3
    if (!from && shop.step === 'store' && travel < 1) {
      // Rise from one shelf to all of them.
      from = { eye: new THREE.Vector3(to.look.x, 1.15, 1.6), look: new THREE.Vector3(to.look.x, 1.05, -2), fov: to.fov, sx: to.sx, sy: to.sy }
    }
    lens = from && travel < 1
      ? { eye: from.eye.clone().lerp(to.eye, k), look: from.look.clone().lerp(to.look, k), fov: mix(from.fov, to.fov, k), sx: mix(from.sx, to.sx, k), sy: mix(from.sy, to.sy, k) }
      : to
    camera.fov = lens.fov
    camera.position.copy(lens.eye)
    camera.lookAt(lens.look)
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8] = -lens.sx
    camera.projectionMatrix.elements[9] = -lens.sy
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    return moved || travel < 1 || turn.yaw !== wish.yaw || turn.pitch !== wish.pitch || turn.zoom !== wish.zoom
  }

  const point = new THREE.Vector3()
  function label(el: HTMLElement | null, spot: THREE.Object3D | null, top: number, on: boolean) {
    if (!el) return
    if (!on || !spot) {
      el.style.opacity = '0'
      return
    }
    spot.getWorldPosition(point)
    point.y += top
    point.project(camera)
    el.style.opacity = '1'
    el.style.transform = `translate(${((point.x + 1) / 2) * width}px, ${((1 - point.y) / 2) * height}px) translate(-50%, -100%)`
  }

  function draw(dt: number, still = false, force = false) {
    const fresh = resize()
    if (!width) return
    if (!force) shop.tick(dt)
    const moving = aim(dt, still)
    const inStore = shop.step === 'store'
    let busy = moving || fresh || force
    if (inStore) {
      hall ??= createHall(small, milk.far, milk.material)
      busy = hall.update(shop.t, shop.plan.every, shop.lanes, dt, still) || busy
    } else {
      const tally = shop.tally, tall = width / height < 0.9
      const slow = shop.step === 'open' || shop.step === 'behind'
      const got = cartons.update(shop.lanes, dt, slow, tall && !!tally, still)
      const calling = shop.step === 'watch' && shop.plan.watch ? shop.lanes : null
      const a = shelf.update(!!tally, tall, calling, dt, still)
      const b = shelf.trips.update(tally?.trips ?? 0, dt, still), c = shelf.missed.update(tally?.missed ?? 0, dt, still)
      if (got.moving || got.taken || got.added || a || b || c) busy = true
      renderer.shadowMap.autoUpdate = busy
      renderer.shadowMap.needsUpdate = busy
      if (got.added) audio.play('place', slow ? 0.8 : 0.4)
      else if (got.taken) audio.play('pick', slow ? 0.8 : 0.22)
      cold.dim(mix(1, 0.62, smooth((camera.position.z + 0.6) / 1.6)))
      shelf.group.updateMatrixWorld()
    }
    // Nothing changed since the last picture: leave it on screen.
    const state = `${shop.step}/${shop.playing}/${Math.round(shop.t * 20)}`
    idle = busy || state !== last ? 0 : idle + 1
    last = state
    if (idle < 3) renderer.render(inStore && hall ? hall.scene : scene, camera)
    const on = !!shop.tally && travel > 0.55
    label(marks().trips, shelf.trips.group, shelf.trips.height(), on)
    label(marks().missed, shelf.missed.group, shelf.missed.height(), on)
    label(marks().slot, hall?.slot ?? null, 0, inStore && travel > 0.7)
    audio.mix(shop.step === 'behind' ? 0.9 : 0.3, inStore ? 0.6 : 0.2)
    if (force) return
    if (dt > 0 && dt < 0.12 && idle < 3) {
      span += strain(dt)
      frames++
      if (span > 2.5) {
        const fps = frames / span
        if (fps < 34 && quality > 0.6) quality = quality > 0.9 ? 0.8 : 0.6
        span = frames = 0
      }
    }
    lastText += dt
    if (lastText > 0.12) {
      lastText = 0
      notify()
    }
  }

  // Drag to look around, wheel or pinch to come closer, tap a carton to take it.
  const ray = new THREE.Raycaster(), at = new THREE.Vector2(), hit = new THREE.Vector3(), front = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.07)
  const fingers = new Map<number, { x: number; y: number }>()
  let gone = 0, apart = 0
  const spread = () => {
    const [a, b] = [...fingers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const laneAt = (e: PointerEvent) => {
    if (shop.step !== 'open') return -1
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(at.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera)
    if (!ray.ray.intersectPlane(front, hit) || hit.y < FLOOR - 0.02 || hit.y > 0.27) return -1
    const lane = Math.round((hit.x - laneX(0)) / (laneX(1) - laneX(0)))
    return lane >= 0 && lane < LANES ? lane : -1
  }
  const down = (e: PointerEvent) => {
    if (e.button) return
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    gone = fingers.size > 1 ? 99 : 0
    if (fingers.size === 2) apart = spread()
  }
  const move = (e: PointerEvent) => {
    const was = fingers.get(e.pointerId)
    if (!was) {
      const lane = laneAt(e)
      canvas.style.cursor = lane >= 0 && shop.hand[lane] ? 'pointer' : 'grab'
      return
    }
    const dx = e.clientX - was.x, dy = e.clientY - was.y
    was.x = e.clientX
    was.y = e.clientY
    if (fingers.size === 2) {
      const now = spread()
      wish.zoom = clamp(wish.zoom * (apart / Math.max(1, now)), 0.55, 1.35)
      apart = now
      return
    }
    gone += Math.hypot(dx, dy)
    if (gone < 6) return
    const reach = shop.step === 'store' ? 0.5 : 0.62
    wish.yaw = clamp(wish.yaw - dx * 0.0032, -reach, reach)
    wish.pitch = clamp(wish.pitch + dy * 0.0026, -0.09, shop.step === 'store' ? 0.1 : 0.34)
  }
  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId) || gone >= 6) return
    const lane = laneAt(e)
    if (lane >= 0 && shop.take(lane)) notify()
  }
  const wheel = (e: WheelEvent) => {
    e.preventDefault()
    wish.zoom = clamp(wish.zoom * Math.exp(e.deltaY * 0.0012), 0.55, 1.35)
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('wheel', wheel, { passive: false })

  return {
    draw,
    capture() {
      idle = 0
      draw(0, false, true)
      return canvas.toDataURL('image/jpeg', 0.92)
    },
    dispose() {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      canvas.removeEventListener('wheel', wheel)
      for (const root of [scene, hall?.scene]) root?.traverse(o => {
        if (o instanceof THREE.InstancedMesh) o.dispose()
        if (!(o instanceof THREE.Mesh)) return
        o.geometry.dispose()
        for (const m of [o.material].flat() as THREE.Material[]) {
          const { map } = m as THREE.MeshStandardMaterial
          map?.dispose()
          m.dispose()
        }
      })
      hall?.dispose()
      sky.dispose()
      key.shadow.dispose()
      renderer.dispose()
    },
  }
}
