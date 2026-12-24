/** The Moon: its dark side against the Sun, braking behind it, the Earth coming up, and the last fifteen kilometres. */
import * as T from 'three'
import { Near, pose, type Act, type Moment, type Tools } from './act'
import { assemble, joined, MID } from './acts-earth'
import { dustSheet, thinFlame } from './fire'
import { groundLight, heightAt, layGround, lightTile, type GroundLight, type GroundPatch, type Tile } from './ground'
import { fly, limits, slopeAt, type Flight, type Pilot } from './lander'
import { clamp, dice, ease, glide, mix, RAD, vec } from './math'
import { descent, LANDED, lunarBurn, lunarOrbit } from './mission'
import { PICTURES } from './planets'
import { frameOf, moonAt, moonTurn, overMoon, setBodies, shipAt } from './where'

/** A strip of the Moon under the orbit, 30 degrees long. */
class Strip {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(40, 1, 4, 3000)
  private light: GroundLight = groundLight()
  private patch: GroundPatch | null = null
  constructor(private t: Tools, private name: 'rise' | 'back', readonly lon: number, private sun: [number, number]) {}
  get ready() {
    if (this.patch) return true; const { store } = this.t, data = store.tile(`${this.name}.bin`), tint = store.picture(PICTURES.moon), fine = store.landMap(this.name)
    if (data && tint && fine) this.lay(data, tint, fine)
    return !!this.patch
  }
  private lay(tile: Tile, tint: T.Texture, fine: T.Texture) {
    const R = 1737.4, l = this.light; l.uCentre.value.set(0, -R, 0); l.uPole.value.set(0, 0, -1); l.uSmall.value = this.t.store.craters; tint.wrapS = T.RepeatWrapping; fine.flipY = false; fine.colorSpace = T.NoColorSpace; fine.anisotropy = 16; fine.minFilter = T.LinearMipmapLinearFilter; fine.needsUpdate = true
    const wide = tile.w * tile.stepX, high = tile.h * tile.stepY, u0 = (this.lon - wide / 2 + 180) / 360, v0 = 0.5 + high / 360
    this.patch = layGround(tile, l, lightTile(tile, (MOON_M * Math.PI) / 180, ...this.sun), this.t.store.light ? 3 : 2, (x, y, height, out) => { const a = (x - this.lon) * RAD, b = y * RAD, r = R + height / 1000; out.set(r * Math.cos(b) * Math.sin(a), r * Math.cos(b) * Math.cos(a) - R, -r * Math.sin(b)) }, [25, 15.8, 12.7, 0.8], { tint, tintBox: [-u0 / (wide / 360), v0 / (high / 180), wide / 360, -high / 180], fine, finePart: this.name === 'rise' ? [24 / 30, 8 / 15] : [1, 1], edge: 0.12, west: this.name === 'rise' })
    this.scene.add(this.patch.mesh)
  }
  draw(near: Near, lon: number, lat: number, km: number, sun: T.Vector3) {
    const R = 1737.4, a = (lon - this.lon) * RAD, b = lat * RAD, r = R + km, c = this.camera, n = near.camera; c.position.set(r * Math.cos(b) * Math.sin(a), r * Math.cos(b) * Math.cos(a) - R, -r * Math.sin(b)); c.quaternion.copy(n.quaternion); c.fov = n.fov; c.aspect = n.aspect; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -near.shift.x; c.projectionMatrix.elements[9] = -near.shift.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld()
    this.light.uSun.value.copy(sun); this.t.stage.gl.render(this.scene, c)
  }
  dispose() { if (this.patch) { this.patch.mesh.geometry.dispose(); this.patch.mesh.material.uniforms.uMap.value.dispose(); this.patch.mesh.material.dispose() } }
}
const MOON_M = 1737400

/** Fills in what the Sun does not reach: a little earthlight, and light from the ground. */
function lightNear(near: Near, t: Tools, ground: number) { near.fill.position.set(0, 1, 0); near.fill.color.setRGB(0.012, 0.014, 0.02); near.fill.groundColor.setRGB(0.6, 0.57, 0.52); near.fill.intensity = ground; near.scene.environment = t.store.surroundings('moon', [0.004, 0.004, 0.006], [0.05, 0.048, 0.044], [0.3, 0.285, 0.26]); near.scene.environmentIntensity = 0.25 + ground * 0.5; near.scene.environmentRotation.set(0, 0, 0) }

export class MoonAct implements Act {
  readonly near: Near
  private back: Strip
  private rise: Strip
  private jet = thinFlame([0.62, 0.72, 1], 1.2, 30, 9, 0.9)
  constructor(private t: Tools) { this.near = new Near(12, t.store.light ? 1024 : 2048); this.near.camera.far = 3000; this.near.scene.add(this.jet); this.back = new Strip(t, 'back', 177, [29, 270]); this.rise = new Strip(t, 'rise', 93, [68, 90]) }
  get ready() { const { store } = this.t; return !!store.rocket && this.maps && this.rise.ready && this.back.ready }
  private get maps() { const { store, planets } = this.t, u = planets.uniforms, day = store.picture(PICTURES.day), clouds = store.cloudMap(), moon = store.picture(PICTURES.moon), shape = store.picture(PICTURES.shape); if (day && u.uDay.value !== day) planets.picture('uDay', day); if (clouds && u.uClouds.value !== clouds) planets.picture('uClouds', clouds); if (moon && u.uMoonMap.value !== moon) planets.picture('uMoonMap', moon); if (shape && u.uMoonShape.value !== shape) planets.picture('uMoonShape', shape); return !!moon && !!shape && !!day }
  /** Longitude where the Earth stands this many degrees above the edge of the Moon, seen from this height. */
  private lonFor(get: number, km: number, above: number) { const e = moonAt(get).negate().applyMatrix3(moonTurn(get)).normalize(), dip = Math.acos(1737.4 / (1737.4 + km)) / RAD; let a = 60, b = 170; for (let i = 0; i < 40; i++) { const c = (a + b) / 2, up = Math.asin(clamp(e.x * Math.cos(c * RAD) + e.y * Math.sin(c * RAD), -1, 1)) / RAD + dip; if (up > above) a = c; else b = c } return a }
  frame(m: Moment) {
    const { store, planets, bodies, stage } = this.t, r = store.rocket; if (!r) return
    planets.uniforms.uPatchOn.value = 0; planets.uniforms.uGround.value = 0; planets.uniforms.uMoonGain.value = 1; stage.exposure = 0.95; stage.glowing = 1; if (r.root.parent !== this.near.scene) this.near.scene.add(r.root); assemble(r, ['lm', 'sm', 'cm']); joined(r); const n = m.narrow
    if (m.at < 8) {
      // The Moon in front of the Sun: only its outer light around the edge, and earthlight on the ground.
      const u = m.at / 8, p = shipAt(m.get), to = moonAt(m.get).sub(p).normalize(); setBodies(bodies, m.get, p); const north = vec(0, 0, 1), side = to.clone().cross(north).normalize(), home = p.clone().negate().normalize()
      planets.uniforms.uCorona.value = 1.7; planets.starlight = 4; stage.exposure = 1.45; stage.glowing = 2; const axis = side.clone().multiplyScalar(0.5).addScaledVector(north, 0.86).normalize(); pose(r.root, axis, home); r.root.position.copy(axis).multiplyScalar(-MID)
      this.near.light(home, vec()); this.near.sun.intensity = 0.62; this.near.sun.color.set(0xb4d2ff); this.near.fill.color.setRGB(0.05, 0.06, 0.09); this.near.fill.groundColor.setRGB(0.02, 0.02, 0.03); this.near.fill.intensity = 1.1; this.near.scene.environment = null; this.jet.visible = false
      this.near.shift.set(n ? 0 : 0.18, n ? -0.05 : 0)
      const aimAt = side.clone().multiplyScalar(n ? 0 : 7.6).addScaledVector(north, n ? 4.3 : 1.55)
      if (m.tracking) this.near.aim(home.clone().multiplyScalar(34).addScaledVector(axis, 18), vec(), north, 43, m)
      else this.near.aim(to.clone().multiplyScalar(-76).addScaledVector(side, mix(4, 2, u)).add(aimAt), aimAt, north, 23, m)
      planets.draw(stage.gl, this.near.camera, this.near.shift, bodies); this.near.draw(stage); return
    }
    this.near.sun.color.set(0xfff6ea); this.near.sun.intensity = 4.1; planets.uniforms.uCorona.value = 0; planets.starlight = 0
    if (m.at < 17) {
      const u = (m.at - 8) / 9, lon = 187 - 15 * u, km = lunarOrbit(m.get).moon, get = m.get; this.over(get, lon, -1.2, km, this.back.lon); const west = vec(-Math.cos((lon - this.back.lon) * RAD), Math.sin((lon - this.back.lon) * RAD), 0), up = vec(Math.sin((lon - this.back.lon) * RAD), Math.cos((lon - this.back.lon) * RAD), 0)
      lightNear(this.near, this.t, 0.55); pose(r.root, west, up); r.root.position.copy(west).multiplyScalar(-MID); this.near.light(bodies.sun, vec())
      this.jet.visible = true; this.jet.position.copy(west).multiplyScalar(9.95); this.jet.quaternion.setFromUnitVectors(vec(0, -1, 0), west); const j = (this.jet.material as T.ShaderMaterial).uniforms; j.uPower.value = ease(lunarBurn.from, lunarBurn.from + 0.66, get) * ease(lunarBurn.to + 0.35, lunarBurn.to, get); j.uTime.value = m.at
      this.jet.visible = j.uPower.value > 0.001
      this.near.shift.set(n ? 0 : 0.16, n ? -0.04 : 0.035)
      if (m.tracking) this.near.aim(west.clone().multiplyScalar(17).addScaledVector(up, 16).add(vec(0, 0, 22)), west.clone().multiplyScalar(1), up, 44, m)
      else this.near.aim(west.clone().multiplyScalar(mix(-20, -30, u)).addScaledVector(up, mix(12, 9, u)).add(vec(0, 0, mix(15, 22, u))), west.clone().multiplyScalar(2).addScaledVector(up, -1.5), up, 48, m)
      this.scene(lon, -1.2, km); return
    }
    if (m.at < 23.5) this.earthrise(m, (m.at - 17) / 6.5)
    else this.undock(m)
  }

  /** The next day: Eagle backs clear of Columbia with its landing gear down. */
  private undock(m: Moment) {
    const { store, bodies } = this.t, r = store.rocket!, n = m.narrow
    const u = Math.max(0, (m.at - 24) / 4), gap = u * (5.8 + 2.2 * u)
    const lon = this.rise.lon - u * 3.8
    this.over(m.get, lon, 0.6, 111, this.rise.lon)
    const up = vec(0, 1, 0), axis = vec(0.88, 0.17, -0.24).normalize()
    lightNear(this.near, this.t, 0.55)
    this.near.light(bodies.sun, vec())
    this.jet.visible = false
    r.legs(true)
    pose(r.root, axis, vec(0, 0, 1))
    r.root.position.copy(axis).multiplyScalar(-MID + gap * 0.46)
    r.parts.lm.position.y -= gap
    r.parts.lm.rotation.z = -0.18 * ease(0.4, 1, u)
    this.near.shift.set(n ? 0 : 0.16, n ? -0.035 : 0)
    const eye = m.tracking ? vec(-16, 8, 28) : vec(mix(-7, -9, u), 9 + 2 * u, mix(29, n ? 46 : 38, u))
    const focus = axis.clone().multiplyScalar(m.tracking ? -2 - 0.4 * gap : -0.19)
    this.near.aim(eye, focus, up, m.tracking ? 39 : 43, m)
    this.scene(lon, 0.6, 111)
  }

  private earthrise(m: Moment, u: number) {
    const { store, bodies } = this.t, r = store.rocket!, n = m.narrow, get = m.get, km = lunarOrbit(m.get).moon
    const above = mix(-1.6, 3.4, ease(0, 1, u))
    const lon = this.lonFor(get, km, above), a = (lon - this.rise.lon) * RAD
    this.near.sun.color.set(0xfff6ea); this.near.sun.intensity = 4.1; this.over(get, lon, 0.6, km, this.rise.lon); const west = vec(-Math.cos(a), Math.sin(a), 0), up = vec(Math.sin(a), Math.cos(a), 0), south = vec(0, 0, 1); lightNear(this.near, this.t, 0.5); this.near.light(bodies.sun, vec()); this.jet.visible = false
    if (r.root.parent !== this.near.scene) this.near.scene.add(r.root)
    const dip = Math.acos(1737.4 / (1737.4 + km)), limb = west.clone().multiplyScalar(Math.cos(dip)).addScaledVector(up, -Math.sin(dip)), rise = limb.clone().cross(south).negate().normalize(); if (rise.dot(up) < 0) rise.negate()
    const earth = bodies.earth.clone().normalize(), across = earth.dot(south)
    const axis = south.clone().multiplyScalar(0.8).addScaledVector(west, 0.45).addScaledVector(up, 0.3).normalize()
    pose(r.root, axis, up)
    r.root.position.copy(axis).multiplyScalar(-MID)
    const dist = 126
    const look = limb.clone().addScaledVector(south, across).addScaledVector(rise, n ? 0.01 : 0.012).normalize()
    const at = look.clone().multiplyScalar(dist).addScaledVector(south, n ? 0 : mix(12, 10, u)).addScaledVector(rise, n ? -7 : -3.5)
    this.near.shift.set(n ? 0 : 0.155, n ? -0.092 : 0)
    if (m.tracking) this.near.aim(vec(25, 17, 20), vec(), up, 40, m)
    else this.look(at.negate(), look, rise, n ? 15 : 15.5, m, dist)
    this.scene(lon, 0.6, km)
  }
  /** Looks along a line rather than at the ship; the hand swings the ship and the eye together. */
  private look(eye: T.Vector3, way: T.Vector3, up: T.Vector3, fov: number, m: Moment, dist: number) { const c = eye.clone().addScaledVector(way, dist); this.near.aim(eye, c, up, fov, m, 0.35) }
  private over(get: number, lon: number, lat: number, km: number, middle: number) { const f = frameOf(overMoon(get, 0, middle, 0)), s = overMoon(get, lat, lon, km); setBodies(this.t.bodies, get, s.at, f); return s }
  private scene(lon: number, lat: number, km: number) { const { planets, stage, bodies } = this.t; planets.draw(stage.gl, this.near.camera, this.near.shift, bodies); stage.gl.clearDepth(); (lon < 130 ? this.rise : this.back).draw(this.near, lon, lat, km, bodies.sun); this.near.draw(stage) }
  leave() { this.t.planets.uniforms.uCorona.value = 0 }
  dispose() { this.near.sun.shadow.dispose(); this.back.dispose(); this.rise.dispose(); this.jet.geometry.dispose(); (this.jet.material as T.Material).dispose() }
}

export const SITE = { lat: 0.67416, lon: 23.47314, sunHeight: 10.64, azimuth: 88.8 } as const
/** The big crater the computer was heading for: metres east, south, and its radius. */
export const westCrater = { x: 366, z: -100, r: 92 } as const

const RING = 72
/** Metres before the pattern of small craters repeats. */
const PATCH = 96
/** Where the eye follows the visitor's ship from, in radians: the side, so the low Sun rakes across the craters. With the Sun behind the eye they look like bumps. */
export const viewTurn = (narrow: boolean) => narrow ? -1.25 : -1.4
/** The landing place, in metres around the spot where Eagle stands. */
export class SiteAct implements Act {
  readonly near: Near
  private wide = new T.Scene()
  private wideCamera = new T.PerspectiveCamera(40, 1, 20, 700000)
  private light = groundLight()
  private tiles: { site: Tile; near: Tile; plain: Tile } | null = null
  private ship = new T.Group()
  private jet = thinFlame([0.85, 0.86, 1], 0.7, 6, 2.6, 0.2)
  private dust = dustSheet()
  private mask: T.WebGLRenderTarget
  private maskCamera = new T.OrthographicCamera(-7.5, 7.5, 7.5, -7.5, 1, 60)
  private maskMaterial = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide })
  private stones: { x: number; z: number; r: number }[] = []
  private ring = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }))
  private plumb = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 1, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }))
  private eye = { from: vec(), to: vec(), set: false }
  /** Set while the visitor flies. */
  flight: Flight | null = null
  pilot: Pilot = { x: 0, z: 0, burn: false }
  /** What is wrong with the ground under the visitor's ship. */
  bad: 'rocks' | 'slope' | null = null
  constructor(private t: Tools) {
    const { store } = t; this.near = new Near(8, store.light ? 1024 : 2048); this.near.camera.far = 7000; this.near.scene.add(this.ship, this.jet, this.dust.root, this.ring, this.plumb); this.ring.frustumCulled = false; this.ring.renderOrder = 7; this.ring.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(RING * 6), 3)); this.ring.geometry.setIndex(Array.from({ length: RING }, (_, i) => { const a = i * 2, b = ((i + 1) % RING) * 2; return [a, a + 1, b, b, a + 1, b + 1] }).flat()); this.mask = new T.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); this.maskCamera.layers.set(1)
  }
  get ready() {
    const { store } = this.t, moon = store.picture(PICTURES.moon), eagle = store.eagle; if (this.tiles) return true
    const f = store.files, site = store.tile('site', f.site), near = store.tile('near', f.near), plain = store.tile('plain', f.plain)
    if (site && near && plain && eagle && moon) this.lay(site, near, plain)
    return !!this.tiles
  }
  /** Height of the land. */
  ground = (x: number, z: number) => { const t = this.tiles; if (!t) return 0; return heightAt(t.site, x, -z) ?? heightAt(t.near, x, -z) ?? heightAt(t.plain, x, -z) ?? 0 }
  rocky = (x: number, z: number) => this.stones.some(s => s.r > 0.75 && Math.hypot(s.x - x, s.z - z) < 4.2 + s.r)
  /** Depth of the small craters that are only painted on, as strong as the paint makes them look. */
  private dent = (x: number, z: number) => { const t = this.tiles?.site; return t ? this.t.store.craters.rise(((x - t.west) / t.stepX + 0.5) / t.w * (2048 / PATCH), ((t.north + z) / t.stepY + 0.5) / t.h * (1536 / PATCH)) * PATCH * 0.64 : 0 }
  /** What would go wrong if the ship came down here. */
  check = (x: number, z: number) => { if (this.rocky(x, z)) return 'rocks' as const; const feet = [[0, 0], [4.7, 0], [-4.7, 0], [0, 4.7], [0, -4.7], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].map(([a, b]) => this.dent(x + a, z + b)); return slopeAt(x, z, this.ground) > limits.slope || Math.max(...feet) - Math.min(...feet) > limits.pit ? 'slope' as const : null }
  private lay(site: Tile, near: Tile, plain: Tile) {
    const l = this.light, { store } = this.t, R = 1737400, sun: [number, number] = [SITE.sunHeight, SITE.azimuth], az = SITE.azimuth * RAD, el = SITE.sunHeight * RAD; l.uCentre.value.set(0, -R, 0); l.uSmall.value = store.craters; l.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); l.uShadow.value = this.mask.texture; l.uGain.value = 1
    const place = (x: number, y: number, height: number, out: T.Vector3) => { const d = x * x + y * y, k = 1 - d / (6 * R * R); out.set(x * k, height - d / (2 * R), -y * k) }
    const inside = (t: Tile, keep: number) => { const x0 = t.west + keep, x1 = t.west + (t.w - 1) * t.stepX - keep, y1 = t.north - keep, y0 = t.north - (t.h - 1) * t.stepY + keep; return (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1 }
    // Where a fine map meets a coarse one, its rim takes the coarse heights so no gap shows.
    const blend = (t: Tile, outer: Tile, width: number) => (x: number, y: number, v: number) => { const d = Math.min(x - t.west, t.west + (t.w - 1) * t.stepX - x, t.north - y, y - (t.north - (t.h - 1) * t.stepY)), k = ease(0, width, d); return k >= 1 ? v : mix(heightAt(outer, x, y) ?? v, v, k) }
    const a = layGround(site, l, lightTile(site, 1, ...sun), 2, place, [2048 / PATCH, 1536 / PATCH, 13.7, 0.8], { height: blend(site, near, 90) }), b = layGround(near, l, lightTile(near, 1, ...sun), store.light ? 2 : 1, place, [13.3, 10.7, 12.6, 0.8], { height: blend(near, plain, 2400), skip: inside(site, 90) }), c = layGround(plain, l, lightTile(plain, 1, ...sun), store.light ? 2 : 1, place, [19.1, 6.3, 11.4, 0.8], { skip: inside(near, 2400), edge: 0.06 })
    this.near.scene.add(a.mesh); this.wide.add(b.mesh, c.mesh); this.tiles = { site, near, plain }
    const body = new T.Mesh(store.eagle!, store.ship); body.castShadow = body.receiveShadow = true; body.layers.enable(1); body.rotation.y = Math.PI / 2; this.ship.add(body); this.scatter()
  }
  /** Boulders thrown out of West Crater, thinning toward the landing place. */
  private scatter() {
    const roll = dice(1969), count = this.t.store.light ? 900 : 1700, shapes = [0, 1, 2].map(k => { const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position, own = dice(50 + k), cuts = Array.from({ length: 9 }, () => vec(own() - 0.5, own() - 0.5, own() - 0.5).normalize().multiplyScalar(0.62 + own() * 0.3)), v = vec(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const c of cuts) { const l = c.length(), over = v.dot(c) / l - l; if (over > 0) v.addScaledVector(c, -over / l) } p.setXYZ(i, v.x, v.y * 0.78, v.z) } g.computeVertexNormals(); return g })
    const list: { x: number; z: number; r: number }[] = []; while (list.length < count) { const near = roll() < 0.8, a = roll() * 6.283, d = near ? westCrater.r * (0.75 + 2.3 * roll() ** 1.7) : 0, x = near ? westCrater.x + Math.cos(a) * d : -300 + roll() * 1100, z = near ? westCrater.z + Math.sin(a) * d : -420 + roll() * 840, r = near ? 0.22 + 2.1 * roll() ** 5 : 0.12 + 0.7 * roll() ** 6; if (Math.hypot(x, z) < 16 && r > 0.3) continue; list.push({ x, z, r }) }
    this.stones = list; const m = new T.MeshStandardMaterial({ color: 0x77736b, roughness: 1 }), at = new T.Matrix4(), el = SITE.sunHeight * RAD, long = 1 / Math.tan(el), shade = new T.CircleGeometry(1, 14); shade.rotateX(-Math.PI / 2)
    shapes.forEach((g, k) => { const own = list.filter((_, i) => i % 3 === k), mesh = new T.InstancedMesh(g, m, own.length); own.forEach((s, i) => mesh.setMatrixAt(i, at.compose(vec(s.x, this.ground(s.x, s.z) + s.r * 0.32, s.z), new T.Quaternion().setFromEuler(new T.Euler(roll() * 0.6, roll() * 6.28, roll() * 0.6)), vec(s.r, s.r, s.r)))); mesh.frustumCulled = false; this.near.scene.add(mesh) })
    const dark = new T.InstancedMesh(shade, new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.94, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), list.length); list.forEach((s, i) => { const half = s.r * (0.9 * long * 0.62 + 0.4), x = s.x - half * 0.92; dark.setMatrixAt(i, at.compose(vec(x, this.ground(x, s.z) + 0.05 + s.r * 0.02, s.z), new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), vec(this.ground(x - half * 0.5, s.z) - this.ground(x + half * 0.5, s.z), half, this.ground(x, s.z - 1) - this.ground(x, s.z + 1)).normalize()), vec(half, 1, s.r * 0.86))) }); dark.frustumCulled = false; dark.renderOrder = 1; this.near.scene.add(dark)
  }
  frame(m: Moment) {
    const { store, planets, bodies, stage } = this.t; if (!this.tiles || !store.eagle) return
    const n = m.narrow, f = this.flight, get = f ? LANDED : m.get, camera = this.near.camera, el = SITE.sunHeight * RAD; planets.uniforms.uPatchOn.value = 0; planets.uniforms.uCorona.value = 0; planets.uniforms.uGround.value = 0; planets.uniforms.uMoonGain.value = 1; planets.starlight = 0; stage.exposure = 1.27; stage.glowing = 0.7
    let x: number, y: number, z: number, lean: number, bank = 0, burn: number; const land = this.ground, bend = (px: number, pz: number) => (px * px + pz * pz) / (2 * 1737400)
    if (f) { x = f.x; y = f.y; z = f.z; lean = f.lean; bank = f.bank; burn = f.thrust * 2 } else { x = glide(descent, get, 4); const high = glide(descent, get, 1); z = x > 20 ? -Math.min(1, x / 700) * 60 * Math.min(1, 2000 / Math.max(x, 1)) : 0; y = high + (high < 400 ? mix(land(x, z), 0, ease(0, 400, high)) : 0); lean = glide(descent, get, 5) * RAD; burn = get < LANDED ? 0.6 : 0 }
    if (!f && get >= LANDED) y = land(0, 0) + 0
    y -= bend(x, z); this.ship.position.set(x, y, z); this.ship.rotation.set(bank, 0, -lean, 'ZXY'); if (f?.state === 'crashed') { this.ship.rotation.set(bank + 0.5, 0.3, -lean - 0.85); this.ship.position.y -= 0.6 }
    const up = vec(0, 1, 0).applyQuaternion(this.ship.quaternion), foot = this.ship.position.clone().addScaledVector(up, 0.55); this.jet.position.copy(foot); this.jet.quaternion.copy(this.ship.quaternion); const j = (this.jet.material as T.ShaderMaterial).uniforms; j.uPower.value = burn; j.uTime.value = f ? f.time : m.at
    const over = Math.max(0, y + bend(x, z) - land(x, z))
    const stir = Math.min(1, burn * ease(26, 3, over) * 0.78 + (f?.state === 'crashed' ? 1.1 * Math.exp(-f.since * 0.9) : 0))
    const dustTime = f ? f.time + f.since : m.at
    this.light.uDust.value.set(x, z, 34, stir)
    this.light.uTime.value = dustTime
    this.dust.root.position.set(x, land(x, z), z)
    this.dust.set(dustTime, stir, 58)
    this.light.uCraft.value.set(x, y + 3, z, ease(2600, 700, over)); const sun = this.light.uSun.value, mc = this.maskCamera; mc.position.set(x, y + 3.6, z).addScaledVector(sun, 30); mc.up.set(0, 1, 0); mc.lookAt(x, y + 3.6, z); mc.updateMatrixWorld(); this.light.uShadowTo.value.copy(mc.projectionMatrix).multiply(mc.matrixWorldInverse)
    const { gl } = stage, back = gl.getRenderTarget(); gl.setRenderTarget(this.mask); gl.setClearColor(0, 1); gl.clear(); this.near.scene.overrideMaterial = this.maskMaterial; const shadows = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.render(this.near.scene, mc); gl.shadowMap.autoUpdate = shadows; this.near.scene.overrideMaterial = null; gl.setRenderTarget(back)
    // Under the visitor's ship: a ring on the ground, green where the legs would stand.
    const guide = !!f && f.state === 'flying'; this.ring.visible = this.plumb.visible = guide
    if (guide) {
      const p = this.ring.geometry.attributes.position as T.BufferAttribute, wide = clamp(over * 0.012, 0.16, 1.1), r = 5.4 + clamp(over * 0.03, 0, 4), bad = this.bad = this.check(x, z); for (let i = 0; i < RING; i++) { const a = (i / RING) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); for (const [k, e] of [[0, r], [1, r + wide]] as const) { const px = x + c * e, pz = z + q * e; p.setXYZ(i * 2 + k, px, land(px, pz) + 0.12, pz) } } p.needsUpdate = true
      ;(this.ring.material as T.MeshBasicMaterial).color.set(bad ? 0xff5a4a : 0x7dffb0); const long = Math.max(0.01, over - 0.4); this.plumb.position.set(x, land(x, z) + long / 2, z); this.plumb.scale.set(1 + over * 0.012, long, 1 + over * 0.012)
    }
    // The eye
    const ship = vec(x, y + 3, z), e = this.eye; let from: T.Vector3, to: T.Vector3, fov = 42, shift: [number, number] = n ? [0, -0.02] : [0.12, 0]
    if (f) {
      // Frame the spacecraft and its projected footprint by their viewing angles.
      // Staying closer than the altitude makes a bank or a burst of thrust legible.
      const flying = f.state === 'flying', turn = viewTurn(n)
      const back = (flying ? 23 : 21) + over * 0.185
      const rise = (flying ? 8 : 4.4) + over * (n ? 0.33 : 0.27)
      const lead = flying ? clamp(over / 65) * (n ? 0.115 : 0.21) : 0
      const high = Math.atan2(rise, back), low = Math.atan2(rise + over + 3, back)
      const pitch = mix(high, low, n ? 0.326 : 0.49)
      const dx = Math.cos(turn), dz = Math.sin(turn)
      from = ship.clone().add(vec(dx * back + f.vx * lead, rise, dz * back + f.vz * lead))
      to = from.clone().add(vec(-dx * Math.cos(pitch), -Math.sin(pitch), -dz * Math.cos(pitch)).multiplyScalar(Math.hypot(back, rise)))
      // Keep the projected footprint between the two thumb controls on approach.
      const clearance = n && flying ? ease(3, 19, over) * ease(128, 68, over) : 0
      fov = flying ? (n ? 50 + 8 * clearance : 56) : 43
      shift = n ? [0, -0.044 + 0.065 * clearance] : [0.16, 0.055]
    }
    else if (m.tracking) {
      // A continuous inspection view, high over the descent stage and its landing site.
      const down = ease(42, 0, over)
      const range = mix(28, 21, down) * (n ? 1.2 : 1)
      from = ship.clone().add(vec(0.18, mix(0.69, 0.51, down), 0.94).multiplyScalar(range))
      to = ship.clone().add(vec(-1, -0.25, 0))
      shift = n ? [0, -0.06] : [0.18, -0.015]
    } else if (m.at < 16) {
      const first = m.at < 8, u = first ? m.at / 8 : (m.at - 8) / 8
      const offset = first ? vec(mix(16, 22, u), mix(9, 15, u), mix(20, 24, u)) : vec(mix(30, 21, u), mix(15, 12, u), mix(13, 16, u))
      from = ship.clone().add(offset)
      to = ship.clone().add(vec(first ? -2.8 : -4.2, first ? -2.5 : -3, 0))
      shift = n ? [0, -0.04] : [0.17, 0.02]
      fov = 43
    } else {
      // The low Sun throws a shadow far ahead. Sight along it, then arc round to the ladder.
      const u = ease(16, 45.5, m.at), v = ease(45.5, 63, m.at)
      const a = mix(mix(n ? 9 : 16, n ? 33 : 49, u), 23, v) * RAD
      const range = mix(mix(42, 24, u), 22.2, v) * (n ? 1.16 : 1)
      const lead = Math.min(n ? 7 : 10, (over + 1.4) / Math.tan(el) * 0.125)
      from = ship.clone().add(vec(Math.cos(a) * range, mix(mix(6.7, 0.9, u), -0.86, v), Math.sin(a) * range))
      to = ship.clone().add(vec(-lead, mix(0.16, -3.3, ease(0, 23, over)), 0))
      fov = mix(43, 39, u)
      shift = n ? [0, -0.012] : [0.15, 0.008]
    }
    if (f && e.set && !m.calm) { const k = 1 - Math.exp(-m.delta * 3.2); e.from.add(vec(f.vx, f.vy, f.vz).multiplyScalar(f.state === 'flying' ? m.delta : 0)).lerp(from, k); e.to.add(vec(f.vx, f.vy, f.vz).multiplyScalar(f.state === 'flying' ? m.delta : 0)).lerp(to, k) } else { e.from.copy(from); e.to.copy(to); e.set = !!f }
    this.near.shift.set(...shift); this.near.aim(e.from, e.to, vec(0, 1, 0), fov, m, f ? 1 : 0.8); const low = land(camera.position.x, camera.position.z) - bend(camera.position.x, camera.position.z) + 1.4; if (camera.position.y < low) { camera.position.y = low; camera.lookAt(e.to); this.near.lens() }
    camera.near = over > 2000 ? 2 : 0.4; this.near.lens(); const s = overMoon(get, SITE.lat, SITE.lon, 0), frame = frameOf(s); setBodies(bodies, get, s.at, frame); bodies.earth.sub(camera.position.clone().multiplyScalar(0.001)); bodies.moon.sub(camera.position.clone().multiplyScalar(0.001)); bodies.sun.copy(sun)
    lightNear(this.near, this.t, 0.4 * ease(3000, 0, over) + 0.12); this.near.sun.intensity = 3.4; this.near.light(sun, ship); this.near.fill.position.set(0, 1, 0)
    planets.uniforms.uGround.value = over < 200 ? 1 : 0; planets.draw(gl, camera, this.near.shift, bodies); gl.clearDepth(); const w = this.wideCamera; w.position.copy(camera.position); w.quaternion.copy(camera.quaternion); w.projectionMatrix.copy(camera.projectionMatrix); const a = w.projectionMatrix.elements, nearest = clamp(over * 0.2, 6, 400), farthest = 700000; a[10] = -(farthest + nearest) / (farthest - nearest); a[14] = (-2 * farthest * nearest) / (farthest - nearest); w.projectionMatrixInverse.copy(w.projectionMatrix).invert(); w.updateMatrixWorld(); gl.render(this.wide, w); this.near.draw(stage)
  }
  /** Moves the visitor's flight on by this much time. */
  step(delta: number) { const f = this.flight; if (!f || !this.tiles) return; let left = Math.min(delta, 0.1); while (left > 0) { const dt = Math.min(left, 1 / 120); fly(f, this.pilot, dt, this.ground, this.check); left -= dt } }
  restart(f: Flight | null) { this.flight = f; this.eye.set = false }
  dispose() {
    this.near.sun.shadow.dispose()
    this.mask.dispose(); this.maskMaterial.dispose()
    for (const o of [this.ring, this.plumb, this.jet]) { o.geometry.dispose(); (o.material as T.Material).dispose() }
    this.dust.dispose()
    const materials = new Set<T.Material>()
    for (const scene of [this.wide, this.near.scene]) scene.traverse(o => {
      if (o instanceof T.InstancedMesh) {
        o.dispose(); o.geometry.dispose()
        materials.add(o.material)
      } else if (o instanceof T.Mesh && o.material instanceof T.ShaderMaterial && o.material.uniforms.uMap) {
        o.geometry.dispose(); o.material.uniforms.uMap.value.dispose(); o.material.dispose()
      }
    })
    materials.forEach(material => material.dispose())
  }
}
