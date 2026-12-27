/** The Moon: its dark side against the Sun, braking behind it, the Earth coming up, and the last fifteen kilometres. */
import * as T from 'three'
import { Near, pose, type Act, type Moment, type Tools } from './act'
import { assemble, joined, MID } from './acts-earth'
import { LUNAR_START, riseAt } from './arrival'
import { approach } from './crew'
import { insulation } from './eagle'
import { dustSheet, thinFlame } from './fire'
import { advanceGround, groundLight, heightAt, layGround, lightTile, type CraterMap, type GroundLight, type GroundPatch, type Tile } from './ground'
import { limits, slopeAt, type Flight } from './lander'
import { advance, Descent, neutral } from './replay'
import { trail } from './trail'
import { clamp, ease, mix, RAD, vec } from './math'
import { ejecta, scatter } from './rocks'
import { LANDED, lunarBurn, lunarOrbit } from './mission'
import { PICTURES } from './planets'
import { frameOf, moonAt, moonTurn, overMoon, setBodies, shipAt } from './where'

/** A strip of the Moon under the orbit, 30 degrees long. */
class Strip {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(40, 1, 4, 3000)
  private light: GroundLight = groundLight()
  private patch: GroundPatch | null = null
  constructor(private t: Tools, private name: 'rise' | 'back', readonly lon: number, private sun: [number, number]) {}
  private building?: Generator<void>
  prepare(budgetMs: number) {
    const { store } = this.t, data = store.orbitTile(this.name), tint = store.picture(PICTURES.moon), fine = store.landMap(this.name)
    // A failed orbital strip exposes the shaded globe below. The landing site
    // still requires all three height tiles, even if the view is degraded.
    if (data === null) return true
    if (!data || !tint || fine === undefined) return false
    if (!this.patch) {
      const craters = store.craters(budgetMs)
      if (!craters) return false
      this.building ??= this.lay(data, tint, craters)
      advanceGround(this.building, budgetMs)
    }
    return this.applyMaps(tint, fine)
  }
  private applyMaps(tint: T.Texture, fine: T.Texture | null) {
    if (!this.patch) return false
    const u = this.patch.mesh.material.uniforms
    u.uTint.value = tint
    if (fine && u.uFine.value !== fine) {
      fine.flipY = false; fine.colorSpace = T.NoColorSpace; fine.anisotropy = 16
      fine.minFilter = T.LinearMipmapLinearFilter; fine.needsUpdate = true
      // The sharper strip is centred in latitude, starting at the west edge.
      const [width, height] = this.name === 'rise' ? [24 / 30, 8 / 15] : [1, 1]
      u.uFine.value = fine
      u.uFineBox.value.set(0, (1 - height) / 2, 1 / width, 1 / height)
    }
    return true
  }
  private *lay(tile: Tile, tint: T.Texture, craters: CraterMap) {
    const R = 1737.4, l = this.light; l.uCentre.value.set(0, -R, 0); l.uPole.value.set(0, 0, -1); l.uSmall.value = craters; tint.wrapS = T.RepeatWrapping
    const wide = tile.w * tile.stepX, high = tile.h * tile.stepY, u0 = (this.lon - wide / 2 + 180) / 360, v0 = 0.5 + high / 360
    const map = yield* lightTile(tile, (MOON_M * Math.PI) / 180, ...this.sun)
    this.patch = yield* layGround(tile, l, map, this.t.store.light ? 3 : 2, (x, y, height, out) => { const a = (x - this.lon) * RAD, b = y * RAD, r = R + height / 1000; out.set(r * Math.cos(b) * Math.sin(a), r * Math.cos(b) * Math.cos(a) - R, -r * Math.sin(b)) }, [25, 15.8, 12.7, 0.8], { tint, tintBox: [-u0 / (wide / 360), v0 / (high / 180), wide / 360, -high / 180], edge: 0.12, west: this.name === 'rise' })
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
  get ready() { return this.prepare(12) }
  prepare(budgetMs: number) {
    return !!this.t.store.rocket && this.maps && this.rise.prepare(budgetMs) && this.back.prepare(budgetMs)
  }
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
  private tiles: { site: Tile; near: Tile; plain: Tile; craters: CraterMap } | null = null
  private building?: Generator<void>
  private ship = new T.Group()
  private body!: T.Mesh
  private base?: T.Mesh
  private scraps = insulation()
  private exhaust = thinFlame([.91, .8, 1], .35, 6.8, 2.06, .87)
  private flash = new T.PointLight(0xffe7bd, 0, 8, 1.6)
  private jet = thinFlame([0.85, 0.86, 1], 0.7, 6, 2.6, 0.2)
  private dust = dustSheet()
  private mask: T.WebGLRenderTarget
  private maskCamera = new T.OrthographicCamera(-7.5, 7.5, 7.5, -7.5, 1, 60)
  private maskMaterial = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide })
  private stones: ReturnType<typeof ejecta> = []
  private rockShade?: ReturnType<typeof scatter>
  private ring = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }))
  private plumb = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 1, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }))
  private eye = { from: vec(), to: vec(), set: false }
  /** Set while the visitor flies. */
  flight: Flight | null = null
  input = neutral()
  pilot = neutral()
  log?: Descent
  private currentPath = trail(0x86eeff)
  private previousPath = trail(0xffb85b, true)
  /** What is wrong with the ground under the visitor's ship. */
  bad: 'rocks' | 'slope' | null = null
  constructor(private t: Tools) {
    const { store } = t; this.near = new Near(8, store.light ? 1024 : 2048); this.near.camera.far = 7000; this.near.scene.add(this.currentPath.group, this.previousPath.group, this.ship, this.jet, this.exhaust, this.scraps.flecks, this.flash, this.dust.root, this.ring, this.plumb); this.ring.frustumCulled = false; this.ring.renderOrder = 7; this.ring.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(RING * 6), 3)); this.ring.geometry.setIndex(Array.from({ length: RING }, (_, i) => { const a = i * 2, b = ((i + 1) % RING) * 2; return [a, a + 1, b, b, a + 1, b + 1] }).flat()); this.mask = new T.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); this.maskCamera.layers.set(1)
  }
  get ready() { return this.prepare(12) }
  prepare(budgetMs: number) {
    if (this.tiles) return true
    const { store } = this.t, moon = store.picture(PICTURES.moon), eagle = store.eagle
    const f = store.files, site = store.tile('site', f.site), near = store.tile('near', f.near), plain = store.tile('plain', f.plain)
    const craters = store.craters(budgetMs)
    if (site && near && plain && eagle && moon && craters) {
      this.building ??= this.lay(site, near, plain, craters)
      advanceGround(this.building, budgetMs)
    }
    return !!this.tiles
  }
  /** Height of the land. */
  ground = (x: number, z: number) => { const t = this.tiles; if (!t) return 0; return heightAt(t.site, x, -z) ?? heightAt(t.near, x, -z) ?? heightAt(t.plain, x, -z) ?? 0 }
  rocky = (x: number, z: number) => this.stones.some(s => s.r > 0.75 && (s.x - x) ** 2 + (s.z - z) ** 2 < (4.2 + s.r) ** 2)
  /** Depth of the small craters that are only painted on, as strong as the paint makes them look. */
  private dent = (x: number, z: number) => { if (!this.tiles) return 0; const t = this.tiles.site; return this.tiles.craters.rise(((x - t.west) / t.stepX + 0.5) / t.w * (2048 / PATCH), ((t.north + z) / t.stepY + 0.5) / t.h * (1536 / PATCH)) * PATCH * 0.64 }
  /** What would go wrong if the ship came down here. */
  check = (x: number, z: number) => { if (this.rocky(x, z)) return 'rocks' as const; const feet = [[0, 0], [4.7, 0], [-4.7, 0], [0, 4.7], [0, -4.7], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].map(([a, b]) => this.dent(x + a, z + b)); return slopeAt(x, z, this.ground) > limits.slope || Math.max(...feet) - Math.min(...feet) > limits.pit ? 'slope' as const : null }
  private *lay(site: Tile, near: Tile, plain: Tile, craters: CraterMap) {
    const l = this.light, { store } = this.t, R = 1737400, sun: [number, number] = [SITE.sunHeight, SITE.azimuth], az = SITE.azimuth * RAD, el = SITE.sunHeight * RAD; l.uCentre.value.set(0, -R, 0); l.uSmall.value = craters; l.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); l.uShadow.value = this.mask.texture; l.uGain.value = 1
    const place = (x: number, y: number, height: number, out: T.Vector3) => { const d = x * x + y * y, k = 1 - d / (6 * R * R); out.set(x * k, height - d / (2 * R), -y * k) }
    const inside = (t: Tile, keep: number) => { const x0 = t.west + keep, x1 = t.west + (t.w - 1) * t.stepX - keep, y1 = t.north - keep, y0 = t.north - (t.h - 1) * t.stepY + keep; return (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1 }
    // Where a fine map meets a coarse one, its rim takes the coarse heights so no gap shows.
    const blend = (t: Tile, outer: Tile, width: number) => (x: number, y: number, v: number) => { const d = Math.min(x - t.west, t.west + (t.w - 1) * t.stepX - x, t.north - y, y - (t.north - (t.h - 1) * t.stepY)), k = ease(0, width, d); return k >= 1 ? v : mix(heightAt(outer, x, y) ?? v, v, k) }
    const spacing = 2
    const a = yield* layGround(site, l, yield* lightTile(site, 1, ...sun), spacing, place, [2048 / PATCH, 1536 / PATCH, 13.7, 0.8], { height: blend(site, near, 90) })
    const b = yield* layGround(near, l, yield* lightTile(near, 1, ...sun), store.light ? 2 : 1, place, [13.3, 10.7, 12.6, 0.8], { height: blend(near, plain, 2400), skip: inside(site, 90) })
    const c = yield* layGround(plain, l, yield* lightTile(plain, 1, ...sun), store.light ? 2 : 1, place, [19.1, 6.3, 11.4, 0.8], { skip: inside(near, 2400), edge: 0.06 })
    this.near.scene.add(a.mesh); this.wide.add(b.mesh, c.mesh)
    const body = new T.Mesh(store.eagle!, store.ship); body.castShadow = body.receiveShadow = true; body.layers.enable(1); body.rotation.y = Math.PI / 2; this.ship.add(body); this.body = body
    yield
    this.stones = ejecta(westCrater, store.light)
    this.rockShade = scatter(this.near.scene, a, spacing, this.stones, l, store.noise)
    this.tiles = { site, near, plain, craters }
  }
  frame(m: Moment) {
    const { store, planets, bodies, stage } = this.t; if (!this.tiles || !store.eagle) return
    const n = m.narrow, f = this.flight, get = f ? LANDED : m.get, camera = this.near.camera, el = SITE.sunHeight * RAD; planets.uniforms.uPatchOn.value = 0; planets.uniforms.uCorona.value = 0; planets.uniforms.uGround.value = 0; planets.uniforms.uMoonGain.value = 1; planets.starlight = 0; stage.exposure = 1.27; stage.glowing = 0.7
    const lift = !f && get >= LUNAR_START - 3, age = lift ? get - LUNAR_START : -1
    if (lift && !this.base) {
      this.base = new T.Mesh(store.eagleStages!.descent, store.ship)
      this.base.castShadow = this.base.receiveShadow = true
      this.base.layers.enable(1)
      this.base.rotation.y = Math.PI / 2
      this.base.position.y = this.ground(0, 0)
      this.near.scene.add(this.base)
    }
    this.body.geometry = lift ? store.eagleStages!.ascent : store.eagle
    if (this.base) this.base.visible = lift
    this.scraps.update(age, this.ground(0, 0))
    this.flash.position.set(0, this.ground(0, 0) + 3.56, 0)
    this.flash.intensity = age > 0 ? 55 * Math.exp(-age * 3) : 0
    let x: number, y: number, z: number, lean: number, bank = 0, burn: number; const land = this.ground, bend = (px: number, pz: number) => (px * px + pz * pz) / (2 * 1737400)
    if (lift) {
      x = -.08 * Math.max(0, age - 7) ** 2
      y = land(0, 0) + riseAt(get).km * 1000
      z = 0
      lean = -.24 * ease(7, 22, age)
      burn = ease(0, .09, age)
    } else {
      const where = f ?? approach(get, land)
      x = where.x; y = where.y; z = where.z; lean = where.lean
      bank = f?.bank ?? 0
      burn = f ? f.thrust * 2 : get < LANDED ? .6 : 0
    }
    if (!f && !lift && get >= LANDED) y = land(0, 0)
    y -= bend(x, z); this.ship.position.set(x, y, z); this.ship.rotation.set(bank, 0, -lean, 'ZXY'); if (f?.state === 'crashed') { this.ship.rotation.set(bank + 0.5, 0.3, -lean - 0.85); this.ship.position.y -= 0.6 }
    const up = vec(0, 1, 0).applyQuaternion(this.ship.quaternion)
    const jet = lift ? this.exhaust : this.jet
    this.jet.visible = !lift && burn > 0
    this.exhaust.visible = lift && burn > 0
    jet.position.copy(this.ship.position).addScaledVector(up, lift ? 2.88 : .55)
    jet.quaternion.copy(this.ship.quaternion)
    const j = (jet.material as T.ShaderMaterial).uniforms
    j.uPower.value = burn
    j.uTime.value = f ? f.time : m.at
    const over = Math.max(0, y + bend(x, z) - land(x, z))
    const stir = lift ? burn * .41 * ease(2, .2, age) : Math.min(1, burn * ease(26, 3, over) * 0.78 + (f?.state === 'crashed' ? 1.1 * Math.exp(-f.since * 0.9) : 0))
    const dustTime = f ? f.time + f.since : m.at
    this.light.uDust.value.set(x, z, 34, stir)
    this.light.uTime.value = dustTime
    this.dust.root.position.set(x, land(x, z), z)
    this.dust.set(dustTime, stir, 58)
    // Keep the lower stage in the shadow map when the cabin leaves the deck.
    const anchor = lift ? vec(0, land(0, 0) + 3.1 + Math.min(5, over/2), 0) : vec(x, y + 3.6, z)
    this.light.uCraft.value.set(anchor.x, anchor.y, anchor.z, lift ? 1 : ease(2600, 700, over))
    // Centres measured on the four foot pads of the indexed mesh (metres).
    const legs = lift ? this.base! : this.ship
    this.light.uPads.value.forEach((pad, i) => {
      const r = i % 2 ? 4.18 : -4.18
      pad.set(i < 2 ? r : 0, .036, i < 2 ? 0 : r).applyQuaternion(legs.quaternion).add(legs.position)
    })
    const sun = this.light.uSun.value, mc = this.maskCamera
    const elevation = lift ? 21.6 * RAD : el
    sun.set(Math.sin(SITE.azimuth * RAD) * Math.cos(elevation), Math.sin(elevation), -Math.cos(SITE.azimuth * RAD) * Math.cos(elevation))
    const height = lift ? 7.5 + Math.min(29, over * .9) : 7.5
    mc.top = height; mc.bottom = -height
    mc.updateProjectionMatrix()
    mc.position.copy(anchor).addScaledVector(sun, 30)
    mc.up.set(0, 1, 0); mc.lookAt(anchor); mc.updateMatrixWorld()
    this.light.uShadowTo.value.copy(mc.projectionMatrix).multiply(mc.matrixWorldInverse)
    const { gl } = stage, back = gl.getRenderTarget(); gl.setRenderTarget(this.mask); gl.setClearColor(0, 1); gl.clear(); this.near.scene.overrideMaterial = this.maskMaterial; const shadows = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.render(this.near.scene, mc); gl.shadowMap.autoUpdate = shadows; this.near.scene.overrideMaterial = null; gl.setRenderTarget(back)
    this.previousPath.draw(f ? this.log?.previous : undefined)
    this.currentPath.draw(f ? this.log?.samples : undefined)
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
      const back = 24 + over * 0.185
      const rise = 9 + over * (n ? 0.33 : 0.27)
      const lead = flying ? clamp(over / 65) * (n ? 0.115 : 0.21) : 0
      const high = Math.atan2(rise, back), low = Math.atan2(rise + over + 3, back)
      const pitch = mix(high, low, n ? 0.326 : 0.49)
      const dx = Math.cos(turn), dz = Math.sin(turn)
      from = ship.clone().add(vec(dx * back + f.vx * lead, rise, dz * back + f.vz * lead))
      to = from.clone().add(vec(-dx * Math.cos(pitch), -Math.sin(pitch), -dz * Math.cos(pitch)).multiplyScalar(Math.hypot(back, rise)))
      // Keep the projected footprint between the two thumb controls on approach.
      const clearance = n && flying ? ease(3, 19, over) * ease(128, 68, over) : 0
      fov = n ? 50 + 8 * clearance : 56
      shift = n ? [0, (m.compact ? -.16 : -.044) + .065 * clearance] : [.16, .055]
      if (m.compact && !n) { shift = [.31, .08]; fov *= 1.17 }

    }
    else if (lift) {
      const climb = ease(2, 9, age), u = ease(-3, 6.8, age)
      const angle = m.tracking ? -.72 : mix(-.92, .42, u)
      const range = (n ? 1.18 : 1) * (m.tracking ? 19 : mix(18.7, 18.4, u) + 4.8 * Math.sin(Math.PI * climb))
      from = ship.clone().add(vec(Math.cos(angle) * range, m.tracking ? 7 : mix(.3, 18.4, climb), Math.sin(angle) * range))
      const lead = m.tracking ? 1.4 : mix(.56, 1.4, ease(.2, 3.8, age)) - 1.08 * Math.sin(Math.PI * ease(.2, 4.2, age))
      to = ship.clone().add(vec(-.2, lead, 0))
      fov = mix(42, 36, climb)
      shift = n ? [0, -.05] : [.17, .006]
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
    // Make space for the approach notes and live takeover button on a short upright phone.
    if (n && m.compact && !f && !lift) { shift[1] -= .068; fov *= 1.12 }
    if (f && e.set && !m.calm) { const k = 1 - Math.exp(-m.delta * 3.2); e.from.add(vec(f.vx, f.vy, f.vz).multiplyScalar(f.state === 'flying' ? m.delta : 0)).lerp(from, k); e.to.add(vec(f.vx, f.vy, f.vz).multiplyScalar(f.state === 'flying' ? m.delta : 0)).lerp(to, k) } else { e.from.copy(from); e.to.copy(to); e.set = !!f }
    this.near.shift.set(...shift); this.near.aim(e.from, e.to, vec(0, 1, 0), fov, m, f ? 1 : 0.8); const low = land(camera.position.x, camera.position.z) - bend(camera.position.x, camera.position.z) + 1.4; if (camera.position.y < low) { camera.position.y = low; camera.lookAt(e.to); this.near.lens() }
    camera.near = over > 2000 ? 2 : 0.4; this.near.lens(); const s = overMoon(get, SITE.lat, SITE.lon, 0), frame = frameOf(s); setBodies(bodies, get, s.at, frame); bodies.earth.sub(camera.position.clone().multiplyScalar(0.001)); bodies.moon.sub(camera.position.clone().multiplyScalar(0.001)); bodies.sun.copy(sun)
    lightNear(this.near, this.t, 0.4 * ease(3000, 0, over) + 0.12); this.near.sun.intensity = 3.4; this.near.light(sun, ship); this.near.fill.position.set(0, 1, 0)
    planets.uniforms.uGround.value = over < 200 ? 1 : 0; planets.draw(gl, camera, this.near.shift, bodies); gl.clearDepth(); const w = this.wideCamera; w.position.copy(camera.position); w.quaternion.copy(camera.quaternion); w.projectionMatrix.copy(camera.projectionMatrix); const a = w.projectionMatrix.elements, nearest = clamp(over * 0.2, 6, 400), farthest = 700000; a[10] = -(farthest + nearest) / (farthest - nearest); a[14] = (-2 * farthest * nearest) / (farthest - nearest); w.projectionMatrixInverse.copy(w.projectionMatrix).invert(); w.updateMatrixWorld(); gl.render(this.wide, w); this.near.draw(stage)
  }
  /** Consume whole steps only. A phone running at 30 Hz and a desktop at
   * 144 Hz now replay the same thrust sequence against the same terrain. */
  private pendingSteps = 0
  step(delta: number, demo: boolean, aided: boolean) {
    const f = this.flight
    if (!f || !this.tiles) return
    this.pendingSteps += Math.min(delta, .1) * (demo && f.state === 'flying' ? 3 : 1) * 120
    while (this.pendingSteps >= 1) {
      if (f.state === 'flying') {
        advance(f, this.pilot, this.input, demo || aided, this.ground, this.check)
        this.log?.record(f, this.pilot, demo || aided, this.ground, this.check)
      } else f.since += 1 / 120
      this.pendingSteps--
    }
  }
  restart(f: Flight | null, aided: boolean) {
    this.flight = f
    this.pendingSteps = 0
    this.pilot = neutral()
    this.log = f?.state === 'flying' ? new Descent(f, aided) : undefined
    this.eye.set = false
  }
  retry(last: boolean) {
    if (!this.log || this.flight?.state === 'flying') return
    const point = this.log.retry(last)
    this.flight = point.flight
    this.pilot = point.pilot
    this.input = neutral()
    this.pendingSteps = 0
    this.eye.set = false
    return point
  }
  dispose() {
    this.previousPath.dispose()
    this.currentPath.dispose()
    this.near.sun.shadow.dispose()
    this.mask.dispose(); this.maskMaterial.dispose()
    this.scraps.dispose()
    for (const o of [this.ring, this.plumb, this.jet, this.exhaust]) { o.geometry.dispose(); (o.material as T.Material).dispose() }
    this.dust.dispose()
    this.rockShade?.geometry.dispose(); this.rockShade?.material.dispose()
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
