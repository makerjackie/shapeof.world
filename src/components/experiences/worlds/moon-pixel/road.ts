/**
 * The road: a dark sky, marker posts one light-second apart, signs, and the planets at their real sizes and distances.
 * One unit is one light-second, and everything is placed relative to the traveller so that the numbers stay exact.
 */
import * as T from 'three'
import { AU, BODIES, clamp, LIGHT_KM, mix, MOON, PLANET_IDS, smooth, SUN, type PlanetId } from './model'
import { Globe } from './globe'
import { ASIDE, Ride, routeFor, type Stop } from './route'
import { SignPost } from './signs'
import type { Sky } from './sky'
import { lightTarget, type Pictures } from './stage'
import { Sun } from './sun'

const EYE = .3, POSTS = 64, SIDE = 1.22
const towards = new T.Vector3(), spot = new T.Vector3()
export type Frame = { width: number; height: number; tall: boolean }

export class Road {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(50, 1, .004, 420)
  readonly back = new T.PerspectiveCamera(17, 3.4, .01, 420)
  readonly mirror = lightTarget(640, 188, { depthBuffer: true, samples: 4 })
  readonly ride: Ride
  readonly sun: Sun
  /** 0 leaves nothing but the void. */
  furniture = 1
  private bare = 1
  private posts: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>
  private dashes: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>
  private boards = new Map<string, SignPost>()
  private globes = new Map<PlanetId, Globe>()
  private moon = new Globe('moon')
  private matrix = new T.Matrix4()
  /** Turn of the head towards the planet, in radians. */
  yaw = 0
  shift = new T.Vector2()
  private frame: Frame = { width: 1, height: 1, tall: false }
  constructor(private sky: Sky, private pictures: Pictures, files: { disc: string; limb: string }, private english: boolean, private anisotropy: number, quick: () => boolean) {
    this.ride = new Ride(routeFor(id => this.far(id)), quick)
    this.sun = new Sun(files); this.sun.mesh.renderOrder = -5; this.scene.add(this.sun.mesh)
    const streak = (body: string, keep = 'a') => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uShow: { value: 1 }, uLong: { value: 0 } },
      vertexShader: 'varying vec3 vAt; varying float vAway; void main() { vAt = position + .5; vec4 mv = viewMatrix * instanceMatrix * vec4(position, 1.); vAway = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uShow, uLong; varying vec3 vAt; varying float vAway; void main() { ${body} float far = 1. - smoothstep(26., 62., abs(vAway)); gl_FragColor = vec4(c, ${keep} * far * uShow); }`, blending: T.NormalBlending })
    this.posts = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), streak('float band = vAt.y + (vAt.x - .5) * .05, a = smoothstep(.02, .42, vAt.y); vec3 c = vec3(.50, .52, .55) * (.45 + .55 * smoothstep(.1, .9, vAt.y)); if (band > .70 && band < .93) { c = vec3(.012); if (vAt.x > .28 && vAt.x < .72 && band > .74 && band < .89) c = vec3(1.5, .56, .09); } float lamp = smoothstep(.72, .77, vAt.y) * smoothstep(.91, .86, vAt.y); c = mix(c, vec3(1.5, .56, .09), lamp * clamp(uLong * 7., 0., 1.));', 'mix(a, max(lamp * .8, a * .03), clamp(uLong * 7., 0., 1.)) / (1. + uLong * mix(6., .05, lamp))'), POSTS * 2)
    this.dashes = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), streak('float a = 1.; vec3 c = vec3(.36, .39, .43);', '1. / (1. + uLong * 4.)'), POSTS * 2)
    for (const m of [this.posts, this.dashes]) { m.frustumCulled = false; m.renderOrder = 3; this.scene.add(m) }
    for (const id of PLANET_IDS) { const g = new Globe(id); g.group.visible = false; this.globes.set(id, g); this.scene.add(g.group) }
    this.globes.get('saturn')!.body.rotation.x = .34; this.globes.get('uranus')!.body.rotation.z = -.5
    this.moon.group.visible = false; this.scene.add(this.moon.group)
  }
  /** How many radii away the ride stops, so that the planet fills a good part of the screen. */
  private far(id: PlanetId) {
    const { width, height, tall } = this.frame, up = Math.tan(this.camera.fov * Math.PI / 360), room = Math.min(up * (tall ? .5 : .60), up * width / height * (tall ? .74 : .5))
    return Math.max(1.5, 1 / Math.sin(Math.atan(room))) * (id === 'saturn' ? (tall ? 1.95 : 1.5) : 1)
  }
  resize(frame: Frame) {
    this.frame = frame; this.camera.aspect = frame.width / frame.height; this.camera.fov = frame.tall ? 58 : 48
    const fresh = routeFor(id => this.far(id)), { ride } = this, at = ride.at >= 0 ? ride.route[ride.at]?.id : null
    ride.route = fresh; if (ride.parked && at) ride.s = fresh[ride.at].rest
  }
  stop(): Stop | null { return this.ride.at < 0 ? null : this.ride.route[this.ride.at] }
  planet(id: PlanetId) { return this.globes.get(id)!.group }

  update(dt: number, time: number, ratio: number) {
    const { ride, camera, scene } = this, { s } = ride
    this.bare = dt > .5 ? this.furniture : mix(this.bare, this.furniture, 1 - Math.exp(-dt * 5))
    // --- posts and lane marks; at speed each one smears into a streak
    const speed = Math.abs(ride.speed), long = Math.min(speed * .011, 40), near = Math.floor(s)
    const streak = clamp((speed - 30) / 400)
    for (let i = 0; i < POSTS; i++) for (const side of [0, 1]) {
      const z = -(near + i - 3 - s), k = i * 2 + side
      this.matrix.makeScale(.032, .34, .012 + long).setPosition(side ? SIDE : -SIDE, .15, z); this.posts.setMatrixAt(k, this.matrix)
      this.matrix.makeScale(.030, .004, .42 + long).setPosition(side ? .42 : -.42, 0, z - .5); this.dashes.setMatrixAt(k, this.matrix)
    }
    this.posts.instanceMatrix.needsUpdate = true; this.dashes.instanceMatrix.needsUpdate = true
    for (const [m, k] of [[this.posts, 1], [this.dashes, .8]] as const) { m.material.uniforms.uShow.value = this.bare * k * (1 - streak * .35); m.material.uniforms.uLong.value = long / 6; m.visible = this.bare > .01 }
    // --- signs
    for (const r of ride.route) {
      if (!r.sign) continue
      const away = r.s - s; let post = this.boards.get(r.id)
      if (away > 75 || away < -30) { if (post) { scene.remove(post.group); post.dispose(); this.boards.delete(r.id) } continue }
      if (speed > 900 && !post) continue
      if (!post) { post = new SignPost(r.sign, r.size!, this.english, this.anisotropy); this.boards.set(r.id, post); scene.add(post.group) }
      const beside = r.id === 'limit' ? 1.05 : r.id === 'farthest' ? (this.frame.tall ? .02 : .30) : 0
      post.group.position.set(beside, r.id === 'farthest' ? .13 : 0, -away); post.show(this.bare * (1 - smooth(48, 74, away)) * (1 - smooth(.1, .6, this.yaw)) * smooth(this.frame.tall ? 1.2 * r.size! / 2.1 : .25, (this.frame.tall ? 2.8 : 1.7) * r.size! / 2.1, away))
    }
    // --- the turn of the head at a planet
    const there = ride.route.find(r => r.planet && Math.abs(r.s - s) < 40), radius = there ? BODIES[there.planet!].mean / LIGHT_KM : 1
    const turn = there ? smooth(radius * (there.planet === 'earth' ? 4.5 : 15), radius * 1.2, Math.abs(s - there.rest)) * ASIDE : 0
    this.yaw = turn
    camera.position.set(0, EYE, 0); camera.rotation.set(0, -this.yaw, 0, 'YXZ'); camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8] -= this.shift.x; camera.projectionMatrix.elements[9] -= this.shift.y
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld()
    // --- planets
    for (const [id, globe] of this.globes) {
      const place = BODIES[id].au * AU, away = place - s, r = BODIES[id].wide / LIGHT_KM, far = this.far(id)
      const seen = globe.group.visible = Math.abs(away) < 400 * r + 60 && r / Math.max(Math.abs(away), .01) > 4e-5
      if (!seen) continue
      globe.group.position.set(BODIES[id].mean / LIGHT_KM * far * Math.sin(ASIDE), EYE, -away); globe.group.scale.setScalar(r); globe.near = Math.abs(away) < r * 60
      globe.update(camera, this.pictures, towards.set(-.12, .10, 1).normalize(), dt)
    }
    const earth = this.globes.get('earth')!.group; this.moon.group.visible = earth.visible
    if (earth.visible) {
      // Its real distance, on the far side, a little to the side of the Earth as seen from the stop.
      this.moon.group.position.copy(spot.set(Math.sin(ASIDE + (this.frame.tall ? .16 : .34)), this.frame.tall ? .21 : .11, -Math.cos(ASIDE + (this.frame.tall ? .16 : .34))).normalize().multiplyScalar(MOON.mean / LIGHT_KM)).add(earth.position)
      this.moon.group.scale.setScalar(BODIES.moon.mean / LIGHT_KM); this.moon.update(camera, this.pictures, towards, dt)
    }
    // --- the Sun behind
    const mesh = this.sun.mesh, d = Math.max(s, SUN * 1.02), size = Math.atan(SUN / Math.sqrt(d * d - SUN * SUN)), least = .0042, shown = Math.max(size, least)
    mesh.position.set(0, EYE, Math.min(d, 200)); mesh.scale.setScalar(Math.tan(Math.min(shown, 1.35)) * Math.min(d, 200) * Sun.HALF); mesh.rotation.y = Math.PI
    const u = mesh.material.uniforms; u.uGlare.value = smooth(.10, .02, size); u.uGain.value = mix(.8, 1.5, u.uGlare.value) * mix(1, .75, clamp(Math.log10(d / 500) / 2)); u.uTurn.value.set(1, 0)
    this.sun.update(this.pictures, time, false)
    this.sky.update(camera.position, ratio, 1)
    this.back.position.copy(camera.position); this.back.rotation.set(0, Math.PI, 0); this.back.updateMatrixWorld()
  }
  draw(gl: T.WebGLRenderer, light: T.WebGLRenderTarget, withMirror: boolean) {
    this.scene.add(this.sky.group)
    if (withMirror) { this.sun.mesh.visible = true; gl.setRenderTarget(this.mirror); gl.clear(); gl.render(this.scene, this.back) }
    this.sun.mesh.visible = false; gl.setRenderTarget(light); gl.clear(); gl.render(this.scene, this.camera)
  }
  /** Places on screen that carry a name. */
  marks(): { id: string; at: T.Vector3; r: number }[] {
    const out: { id: string; at: T.Vector3; r: number }[] = [], here = this.ride.at >= 0 ? this.ride.route[this.ride.at] : null
    if (here?.id === 'earth' && this.ride.parked) out.push({ id: 'moon', at: this.moon.group.position, r: BODIES.moon.mean / LIGHT_KM })
    return out
  }
  dispose() {
    for (const b of this.boards.values()) b.dispose(); for (const g of this.globes.values()) g.dispose(); this.moon.dispose(); this.sun.dispose(); this.mirror.dispose()
    for (const m of [this.posts, this.dashes]) { m.geometry.dispose(); m.material.dispose(); m.dispose() }
  }
}
