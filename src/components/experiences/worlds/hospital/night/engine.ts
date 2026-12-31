import * as T from 'three'
import type { Building, Shape } from './assets'
import { createCrowd, type Crowd, type Figure } from './crowd'
import { fadeFloors, floorFocus } from './focus'
import type { NightStop } from './story'
import { hourAt } from './hours'
import { bays, extraBay, FLOORS, LIFT, lightAt, wardOf } from './places'
import { BEDS, type Night } from './model'
import { cityMaterial, earthMaterial, peopleMaterial, propsMaterial, shadowMaterial, shared, shellMaterial, skyMaterial, trolleyMaterial } from './shaders'
import { strain } from '~/lib/frame-pace'

export type View = { yaw: number; pitch: number; zoom: number; x: number; y: number }
export const still: View = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 }
/** A piece of the section to look at, in metres, and the free part of the screen to put it in. */
export type Shot = { x: number; y: number; w: number; h: number; yaw?: number; pitch?: number }
export type Room = { x: number; y: number; w: number; h: number }
export type Frame = {
  stop: NightStop; picked?: number; night: Night; minute: number; shot: Shot; room: Room; view: View
  dt: number; still: boolean; cut: boolean
}
const PLANE = -3, FOV = 17
const lampOf = [4, 0, 4, 3, 1, 1]
/** The probes lie on the floor. Under a bed they are in its shadow, so whoever lies on one borrows the light beside it. */
const BESIDE = -3.1
const soften = (v: number) => v > .5 ? .5 + (v - .5) * .3 : v

/** Many copies of one shape. Every frame writes where each stands and how. */
function copies(shape: T.BufferGeometry, material: T.Material, max: number, sizes: Record<string, number>) {
  const g = new T.InstancedBufferGeometry()
  for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a)
  g.setIndex(shape.index); g.instanceCount = 0
  const data: Record<string, Float32Array> = {}, attributes: T.InstancedBufferAttribute[] = []
  for (const [name, size] of Object.entries(sizes)) {
    const a = new T.InstancedBufferAttribute(data[name] = new Float32Array(max * size), size)
    a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); attributes.push(a)
  }
  const mesh = new T.Mesh(g, material); mesh.frustumCulled = false
  return { mesh, data, begin: () => { g.instanceCount = 0 }, next: () => g.instanceCount < max ? g.instanceCount++ : max - 1, end: () => { for (const a of attributes) a.needsUpdate = true; mesh.visible = g.instanceCount > 0 } }
}
const person = { spot: 3, turn: 4, pose: 4, coat: 3, hair: 3, lit: 3, lamp: 1 }
const colours = new Map<string, T.Color>()
const colour = (hex: string) => { let c = colours.get(hex); if (!c) colours.set(hex, c = new T.Color(hex)); return c }

export function createBuilding(canvas: HTMLCanvasElement, building: Building) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false })
  renderer.outputColorSpace = T.LinearSRGBColorSpace; renderer.autoClear = true
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV, 1, 1, 400)
  shared.lightMap.value = building.light
  const add = (g: T.BufferGeometry, m: T.Material, order = 0) => { const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; scene.add(mesh); return mesh }
  const sky = add(new T.PlaneGeometry(2, 2), skyMaterial(), -5), shellMat = shellMaterial(), propsMat = propsMaterial(), folk = peopleMaterial(), metal = trolleyMaterial()
  add(city(), cityMaterial(), -4)
  add(building.shapes.shell, shellMat); for (const id of ['lower', 'middle', 'upper'] as const) add(building.shapes[id], propsMat)
  const ground = new T.BufferGeometry(), soil: number[] = []
  for (const [x0, y0, x1, y1] of [[-140, -70, -12.3, -.5], [12.3, -70, 140, -.5], [-12.3, -70, 12.3, -4.4]]) soil.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0)
  ground.setAttribute('position', new T.Float32BufferAttribute(soil, 3)); add(ground, earthMaterial())
  const liftLight = new T.MeshBasicMaterial({ vertexColors: true }), lifts = add(cabin(), liftLight)
  const groups = Object.fromEntries((['man', 'woman', 'staff', 'elder', 'lying'] as const).map(id => [id, copies(building.shapes[id], folk, 48, person)])) as Record<Exclude<Shape, 'shell' | 'lower' | 'middle' | 'upper' | 'trolley'>, ReturnType<typeof copies>>
  const carts = copies(building.shapes.trolley, metal, 6, { spot: 3, lit: 3, lamp: 1 }), shades = copies(new T.PlaneGeometry(1, 1), shadowMaterial(), 96, { spot: 3, size: 3 })
  shades.mesh.renderOrder = 2
  for (const g of [...Object.values(groups), carts, shades]) scene.add(g.mesh)

  let crowd: Crowd | null = null, clock = 0, cabY = 0, quality = 1, frames = 0, spent = 0, slow = 0, W = 0, H = 0, gone = false
  const eye = { x: 0, y: 8, d: 80, yaw: -.2, pitch: .1, ox: 0, oy: 0, set: false }, light = new Float32Array(3)
  const v = new T.Vector3(), aim = new T.Vector3()

  function put(f: Figure) {
    if (f.shown < .03) return
    const lying = f.lie > .5, g = groups[lying ? 'lying' : f.build], i = g.next(), { data } = g
    lightAt(f.floor, f.x, lying ? Math.max(f.z, BESIDE) : f.z, light, 0); light[0] = soften(light[0])
    data.spot.set([f.x, f.y + (lying ? f.lift : 0), f.z], i * 3)
    data.turn.set([f.yaw, lying ? f.flip : 1, lying ? 1 : 0, !lying && f.build === 'elder' ? .1 : 0], i * 4)
    data.pose.set([f.phase, lying ? 0 : f.walk, lying ? 0 : f.sit, lying ? 0 : f.work], i * 4)
    const c = lying && f.build !== 'elder' ? colour('#c9cbc6') : colour(f.tint), hair = colour(f.hair)
    data.coat.set([c.r * f.shown, c.g * f.shown, c.b * f.shown], i * 3)
    data.hair.set(f.build === 'staff' && !lying ? [c.r * .9, c.g * .9, c.b * .9] : [hair.r, hair.g, hair.b], i * 3)
    const k = .35 + .65 * f.shown; data.lit.set([light[0] * k, light[1] * k, light[2] * k], i * 3); data.lamp[i] = lampOf[f.floor]
    if (!lying) { const s = shades.next(); shades.data.spot.set([f.x, FLOORS[f.floor], f.z + .02 + .16 * f.sit], s * 3); shades.data.size.set([.78, .62, .5 * f.shown * (Math.abs(f.y - FLOORS[f.floor]) < .1 ? 1 : 0)], s * 3) }
    if (f.cart) cart(f.x, f.y, f.z, f.floor)
  }
  function cart(x: number, y: number, z: number, floor: number) {
    const i = carts.next(); lightAt(floor, x, Math.max(z, BESIDE), light, 0)
    carts.data.spot.set([x, y, z], i * 3); carts.data.lit.set(light, i * 3); carts.data.lamp[i] = lampOf[floor]
    const s = shades.next(); shades.data.spot.set([x, FLOORS[floor], z], s * 3); shades.data.size.set([2.3, 1.05, Math.abs(y - FLOORS[floor]) < .1 ? .5 : 0], s * 3)
  }
  function look({ shot, room, view, dt, still, cut }: Frame) {
    const half = Math.tan(T.MathUtils.degToRad(FOV / 2)), k = still || cut || !eye.set ? 1 : 1 - Math.exp(-dt * 3.1), hands = view.zoom !== 1 || view.x || view.y || view.yaw || view.pitch
    const d = Math.max(shot.h / (2 * half * room.h), shot.w / (2 * half * (W / H) * room.w)) / view.zoom, q = hands && dt < .2 ? Math.max(k, 1 - Math.exp(-dt * 16)) : k
    eye.d += (d - eye.d) * q; eye.x += (shot.x + view.x - eye.x) * q; eye.y += (shot.y + view.y - eye.y) * q
    eye.yaw += ((shot.yaw ?? 0) + view.yaw - eye.yaw) * q; eye.pitch += ((shot.pitch ?? .1) + view.pitch - eye.pitch) * q
    eye.ox += (room.x - .5 - eye.ox) * k; eye.oy += (room.y - .5 - eye.oy) * k; eye.set = true
    aim.set(eye.x, eye.y, PLANE)
    camera.position.set(Math.sin(eye.yaw) * Math.cos(eye.pitch), Math.sin(eye.pitch), Math.cos(eye.yaw) * Math.cos(eye.pitch)).multiplyScalar(eye.d).add(aim)
    camera.near = Math.max(.5, eye.d - 30); camera.far = eye.d + 130
    camera.setViewOffset(W, H, -eye.ox * W, -eye.oy * H, W, H); camera.lookAt(aim); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  }
  function size(photo: boolean) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return false
    const limit = photo ? 4e6 : w < 900 ? 1.9e6 : 3.3e6, ratio = Math.min(photo ? 3 : 2, devicePixelRatio || 1, Math.sqrt(limit / (w * h))) * (photo ? 1 : quality)
    if (W !== w || H !== h || Math.abs(renderer.getPixelRatio() - ratio) > .01) { W = w; H = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false) }
    return true
  }
  function render(frame: Frame, photo = false) {
    if (gone || !size(photo)) return
    const { dt, night, minute } = frame
    fadeFloors(shared.floors.value, floorFocus(frame.stop, night, minute, frame.picked, frame.shot), dt, frame.still || frame.cut)
    if (dt > .001 && dt < .2 && !photo) {
      frames++; spent += strain(dt)
      if (spent > 2) { const rate = frames / spent; slow = rate < 42 ? slow + 1 : 0; if (slow > 1 && quality > .6) { quality -= .15; slow = 0 } frames = spent = 0 }
    }
    clock += frame.still ? 0 : dt
    crowd ??= createCrowd(night)
    const rider = crowd.update(night, minute, frame.still ? 0 : Math.min(dt, .1), frame.still)
    const hour = hourAt(minute)
    shared.lamps.value.forEach((l, i) => l.fromArray(hour.lamps, i * 3)); shared.time.value = clock
    shared.awake.value = hour.awake; shared.above.value.fromArray(hour.above).divideScalar(255); shared.horizon.value.fromArray(hour.horizon).divideScalar(255); shared.earth.value.fromArray(hour.earth).divideScalar(255)
    look(frame)
    v.set(0, 0, -60).project(camera); (sky.material as T.ShaderMaterial).uniforms.line.value = v.y * .5 + .5
    const all = [...Object.values(groups), carts, shades]
    for (const g of all) g.begin()
    for (const f of crowd.figures) put(f)
    if (night.change === 'bay') cart(extraBay.x, 0, extraBay.z, 1)
    if (night.change === 'bed') { const w = wardOf(BEDS); cart(w.x, FLOORS[w.floor], w.z, w.floor) }
    for (const g of all) g.end()
    cabY = rider ?? (frame.still ? 0 : cabY); lifts.position.y = cabY
    // The car's interior is a separate vertex-colour mesh in the lift shaft.
    let floor = 0
    while (floor + 1 < FLOORS.length && cabY > (FLOORS[floor] + FLOORS[floor + 1]) / 2) floor++
    liftLight.color.setScalar(1 - shared.floors.value[floor])
    renderer.render(scene, camera)
  }
  const project = (x: number, y: number, z: number) => { v.set(x, y, z).project(camera); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H } }
  /** Where a point on the screen lands on the plane through the beds. */
  function unproject(px: number, py: number) {
    v.set(px / W * 2 - 1, 1 - py / H * 2, .5).unproject(camera).sub(camera.position)
    const k = (PLANE - camera.position.z) / v.z
    return { x: camera.position.x + v.x * k, y: camera.position.y + v.y * k }
  }
  function dispose() {
    if (gone) return
    gone = true
    scene.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
    building.light.dispose(); shared.lightMap.value = null
    renderer.dispose()
  }
  return { render, project, unproject, dispose, crowd: () => crowd, metres: () => 2 * eye.d * Math.tan(T.MathUtils.degToRad(FOV / 2)) / H, stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio: renderer.getPixelRatio() }) }
}
export type BuildingView = ReturnType<typeof createBuilding>

/** The town behind, as flat shapes in the haze. Its windows go out one by one. */
function city() {
  const at: number[] = [], kind: number[] = []
  let seed = 11
  const random = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647 }
  const sheet = (x0: number, y0: number, x1: number, y1: number, z: number, k: number) => { at.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z); for (let i = 0; i < 6; i++) kind.push(k) }
  for (let x = -96; x < 96;) {
    const w = 5 + random() * 9, h = 5 + random() ** 2 * 13, z = -58 - random() * 26
    sheet(x, -14, x + w, h, z, -1)
    if (random() < .4) sheet(x + w * .3, h, x + w * .62, h + 1.6, z, -1)
    for (let row = h - 1.2; row > .5; row -= 1.25) for (let u = x + .7; u < x + w - .8; u += .95) if (random() < .24) sheet(u, row, u + .4, row + .56, z + .1, random())
    x += w * (.8 + random() * .5)
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('kind', new T.Float32BufferAttribute(kind, 1))
  return g
}
function cabin() {
  const g = new T.BoxGeometry(2.08, 2.36, 1.9), n = g.attributes.normal, p = g.attributes.position, c = new Float32Array(p.count * 3)
  // The inside of a lit box, open at the front.
  const index: number[] = [], from = g.index!
  for (let i = 0; i < from.count; i += 3) if (n.getZ(from.getX(i)) < .5) index.push(from.getX(i), from.getX(i + 2), from.getX(i + 1))
  for (let i = 0; i < p.count; i++) {
    const ceiling = n.getY(i) > .5, floor = n.getY(i) < -.5, k = ceiling ? .93 : floor ? .5 : .56 + .2 * (p.getY(i) / 1.18), t = ceiling ? [1, 1, .97] : [.97, 1, 1]
    c.set([k * t[0], k * t[1], k * t[2]], i * 3)
  }
  g.setIndex(index); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.translate(LIFT, 1.2, -3.52)
  return g
}
export { bays }
