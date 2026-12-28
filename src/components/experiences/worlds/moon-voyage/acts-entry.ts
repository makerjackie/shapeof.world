/** From the service-module separation to the Pacific. All poses, heat
 * and deployment states come from the same reversible mission clock. */
import * as T from 'three'
import { pose, type Moment, type Tools } from './act'
import { SpaceAct } from './acts-earth'
import { ENTRY, IMPACT_AT, returnFlight } from './arrival'
import { EarthLandingSystem } from './chutes'
import { commandModule } from './capsule'
import { Kit } from './kit'
import { ease, mix, RAD, vec } from './math'
import { Pacific, swell } from './pacific'
import { Splash, uprightingBags } from './recovery'
import { entryState, ionSheath, recoverySkin, UNCOVER } from './reentry'
import { frameOf, overEarth, setBodies } from './where'

type Entry = ReturnType<typeof entryState>

export class EntryAct extends SpaceAct {
  private ocean: Pacific
  private splash: Splash
  private bags: ReturnType<typeof uprightingBags>
  private rig = new EarthLandingSystem()
  private cabin = new T.Group()
  private hull: T.Mesh
  private apex: T.Mesh
  private skin: ReturnType<typeof recoverySkin>
  private plasma: ReturnType<typeof ionSheath>
  constructor(t: Tools) {
    super(t, 5)
    this.ocean = new Pacific(t.store.noise, t.store.light)
    this.splash = new Splash(t.store.noise, t.store.light)
    this.bags = uprightingBags(t.store.ship)
    this.skin = recoverySkin(t.store.noise)
    this.plasma = ionSheath(t.store.noise, t.store.light)
    const a = new Kit(), b = new Kit()
    commandModule(a, b)
    this.hull = a.mesh(this.skin.material)
    this.apex = b.mesh(this.skin.material)
    this.cabin.add(this.hull, this.apex, this.plasma, this.bags.cluster)
    this.near.scene.add(this.cabin, this.rig.group, this.splash.root)
  }
  get ready() { return this.maps }
  private get dawn() { return this.t.store.surroundings('dawn', [.164, .264, .462], [.74, .65, .58], [.045, .115, .166]) }

  private passes = 0
  /** The glowing gas, the cloth and the sea are first needed in the middle of the fall. Build them while the ship is
   * still coasting home: the reflections, then the programs, and once the driver has had time to link those, one draw
   * of everything into a corner of the light buffer, which the next frame clears. */
  prime() {
    const { stage: { gl, light } } = this.t, n = this.near, pass = this.passes++
    if (pass === 0) n.scene.environment = this.dawn
    else if (pass === 1) { gl.compile(n.scene, n.camera); this.ocean.compile(gl) }
    else if (pass === 45) {
      const hidden: T.Object3D[] = []
      n.scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true } })
      n.camera.position.set(0, 9, 60); n.camera.lookAt(0, 9, 0); n.lens()
      light.scissor.set(0, 0, 2, 2); light.scissorTest = true
      gl.setRenderTarget(light); gl.clearDepth(); gl.render(n.scene, n.camera)
      this.ocean.draw(gl, n.camera, n.shift, vec(0, 1, 0), 4000, -20, 0)
      light.scissorTest = false; light.scissor.set(0, 0, light.width, light.height)
      for (const o of hidden) o.visible = false
    }
    return pass >= 45
  }

  frame(m: Moment) {
    const { get, at, narrow } = m
    const { stage, planets, bodies, store } = this.t
    const n = this.near, e = entryState(get), drift = at - IMPACT_AT
    const h = get < ENTRY ? returnFlight(get).earth : e.height
    const spot = overEarth(get, e.lat, e.lon, h)
    // One local east/up/south frame right through the atmosphere. At first
    // we see the curve of the Earth, later its cloud layer and the ocean.
    // Both use the same sight line, camera and computed direction to the Sun.
    setBodies(bodies, get, spot.at, frameOf(spot))
    const sun = bodies.sun
    const down = ease(11.03, 13.19, at), dawn = ease(10.35, 13.32, at)
    const sky = ease(10.31, 13.28, at)
    this.skin.heat.value = e.heat
    this.skin.burnt.value = e.scorch
    this.bags.set(e.deployed, at)
    const axis = this.orient(m, e, down)
    const height = h * 1000 + swell(drift) * ease(.048, 0, h) + .25 - 1.07 * ease(0, .33, e.elapsed)
      - .84 * Math.sin(Math.max(0, e.elapsed) * 4.6) * Math.exp(-Math.max(0, e.elapsed) * 1.85)
    this.splash.set(e.elapsed, -height)
    const release = Math.max(0, get - UNCOVER)
    this.apex.visible = release < 7
    this.apex.position.set(-release * 1.71, release * 8.4, release * .82)
    this.apex.rotation.set(release * .28, release * .4, release * .33)
    this.rig.group.visible = release > 0
    if (release > 0) this.rig.frame(get, at, sun, this.cabin, this.apex, m.calm)
    this.patch(null)
    planets.uniforms.uGround.value = 0
    planets.uniforms.uCorona.value = 0
    planets.uniforms.uNightGain.value = .62
    planets.starlight = .21 * (1 - e.heat) * (1 - dawn)
    n.fill.position.set(0, 1, 0)
    n.fill.color.setRGB(mix(.38, .79, dawn), mix(.44, .858, dawn), mix(.63, .99, dawn))
    n.fill.groundColor.setRGB(mix(.38 + .5 * e.heat, .29, dawn), mix(.39, .41, dawn), mix(.47, .51, dawn))
    n.fill.intensity = mix(.68 + .44 * e.heat, 1.47, dawn)
    n.sun.intensity = mix(.38, 1.57, dawn)
    n.light(sun.clone().setY(mix(sun.y, .34, dawn)).normalize(), vec(0, 1, 0))
    n.scene.environment = this.dawn
    n.scene.environmentIntensity = mix(.125 + .08 * e.heat, .68, dawn)
    n.scene.environmentRotation.set(0, 0, 0)
    stage.exposure = .94 + .25 * dawn
    stage.glowing = mix(.89, .55, dawn)
    const inspect = !!m.tracking
    const peak = ease(.8, 4.2, at) * ease(11, 6.7, at)
    const aim = axis.clone().multiplyScalar(inspect ? 1.1 : mix(1.1, narrow ? 1.47 : 2.1, peak))
    const range = (narrow ? 1.22 : 1) * (inspect ? 15.9 : 13.9 + 5.6 * peak)
    const az = (inspect ? .38 : mix(-.31, .55, ease(.4, 7.2, at))) + .722 + (inspect ? -1.88 : -1.83) * ease(9.52, 12.69, at)
    const angle = Math.acos(6371 / (6371 + Math.max(0, h))) - .075 + .102 * peak
    const eye = vec(Math.sin(az), Math.tan(angle), Math.cos(az)).setLength(range).add(aim)
    const low = this.recoveryView(m, e)
    eye.lerp(low.eye, down)
    aim.lerp(low.focus, down)
    // On short upright phones keep the canopy and then the tops of the
    // inflated bags below the instruments and the landing practice button.
    const room = narrow && m.compact ? .134 * ease(14, 18, at) + .09 * ease(IMPACT_AT + 3.5, IMPACT_AT + 7.8, at) : 0
    n.shift.set(narrow ? 0 : mix(.18, .19, down), narrow ? mix(-.036, -.012, down) - room : mix(.012, .022, down))
    n.camera.near = .074
    n.aim(eye, aim, vec(0, 1, 0), mix(37, 41, down) + 25 * room, m)
    if (n.camera.position.y + height < 1.2) {
      n.camera.position.y = 1.2 - height
      n.camera.lookAt(aim)
      n.lens()
    }
    if (sky < 1) this.sky()
    stage.gl.clearDepth()
    if (sky > 0) this.ocean.draw(stage.gl, n.camera, n.shift, sun, height, drift, sky)
    stage.gl.render(n.scene, n.camera)
  }

  private orient(m: Moment, e: Entry, down: number) {
    const { get, at } = m
    const up = vec(0, 1, 0), along = vec(.75, 0, -.66).normalize()
    const side = along.clone().cross(up), t = get - ENTRY
    const path = 6.5 * ease(96, 20, t) - 1.2 * ease(89, 135, t) + 3.2 * ease(185, 291, t)
      + 14 * ease(312, 465, t) + 62 * ease(454, 556, t)
    const pitch = (path + 17 * ease(421, 367, t)) * RAD
    const axis = along.clone().multiplyScalar(-Math.cos(pitch)).addScaledVector(up, Math.sin(pitch))
    const roll = .29 + 1.36 * ease(106, 151, t) - 1.75 * ease(207, 271, t)
    const wobble = m.calm ? 0 : Math.sin(at * 8) * .015 * e.lift
    pose(this.cabin, axis, side)
    this.cabin.rotateY(roll + wobble)
    this.cabin.position.set(0, 0, 0)
    this.plasma.visible = e.heat > .008
    const u = this.plasma.material.uniforms
    u.uFlux.value = e.heat; u.uTime.value = at; u.uGas.value = e.gas
    u.uSlip.value = -.129 * e.lift * Math.cos(roll)
    if (down > 0) {
      const tilt = -.15 - .24 * ease(17, 21, at)
      const swing = m.calm ? 0 : .071 * Math.sin(1.2 * at) + .035 * Math.sin(2.86 * at)
      const flip = ease(.02, 2.26, e.elapsed)
      const angle = mix(tilt, -Math.PI + .16, flip) * (1 - e.right) + swing
      const wet = new T.Euler(-.12 + .86 * swing, -.87 + at * .009, angle, 'YZX')
      this.cabin.quaternion.slerp(new T.Quaternion().setFromEuler(wet), down)
      const y = vec(0, 1, 0).applyQuaternion(this.cabin.quaternion)
      this.cabin.position.set(0, 1.07, 0).addScaledVector(y, -1.07).multiplyScalar(down)
    }
    return axis
  }

  private recoveryView(m: Moment, e: Entry) {
    const { at, narrow, tracking } = m
    const small = ease(13.06, 14.69, at)
    const big = ease(17.93, 19.2, at)
    const land = ease(IMPACT_AT - 5.1, IMPACT_AT - 2.65, at)
    const follow = tracking ? 0 : 1 - land
    const wide = narrow ? 1.16 : 1
    const reefed = big * (1 - e.reef)
    const range = wide * (14.8 + (small * 38 + big * 93 + reefed * 22) * follow + 6.8 * Math.sin(Math.PI * land))
    const focus = vec(0, 1.46 + (small * 8.5 + big * 14.7 + reefed * 3.1) * follow, 0)
    const focusChutes = ease(17.8, 19.2, at) * (1 - land)
    // Rise gently as the capsule rights itself so that the three separate
    // bags remain countable against the dawn sky from the final camera.
    const survey = ease(IMPACT_AT + 3.5, IMPACT_AT + 7.8, at)
    const theta = mix(-.78 - (.46 - .35 * focusChutes) * Math.sin(at * .51) + .26 * land, -.87 + at * .009, survey)
    const lift = mix(.12 * Math.sin(at * .92), .076 + .165 * survey, land)
    const arm = vec(Math.sin(theta), lift, Math.cos(theta)).setLength(range)
    return { eye: focus.clone().add(arm), focus }
  }
  dispose() {
    super.dispose()
    this.plasma.geometry.dispose()
    this.plasma.material.dispose()
    this.hull.geometry.dispose()
    this.apex.geometry.dispose()
    this.skin.material.dispose()
    this.ocean.dispose()
    this.rig.dispose()
    this.splash.dispose()
    this.bags.dispose()
  }
}
