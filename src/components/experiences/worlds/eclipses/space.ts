/**
 * The Earth, the Moon and their shadows from outside, all to one true scale: one unit
 * is the Earth's radius, so the Moon really is some sixty units away.
 */
import * as T from 'three'
import { ECLIPSES, pathOf, shadowAt, shadowCentre, groundPoint, type Elements, type Shadow, type Vec } from './besselian'
import { KM_PER_UNIT, R_EARTH, R_MOON, penumbraRadiusAt, umbraLength, umbraRadiusAt } from './eclipses-model'
import { earthTurn, placeAt, type Meeting } from './ephemeris'
import { NOISE, SUNLIGHT } from './glsl'
import { Ribbon } from './ribbon'
import type { Brush, Painter } from './stage'

const SQUASH = 1 - 1 / 298.257, E2 = 1 - SQUASH * SQUASH
const vec = (v: Vec) => new T.Vector3(...v)

const EARTH_VERTEX = /* glsl */`
varying vec3 vN, vWorld;
void main() { vN = normalize(position); vec4 w = modelMatrix * vec4(position.xy, position.z * ${SQUASH.toFixed(6)}, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

const EARTH_FRAGMENT = /* glsl */`
precision highp float;
uniform sampler2D uDay, uNight, uCloud, uNear; uniform vec4 uBox; uniform float uNearOn, uCloudOn, uNightOn, uShade, uGlow, uPin; uniform vec3 uAxis, uEast, uNorth, uEye, uSpot; uniform vec4 uCone; uniform vec2 uOff, uTan;
varying vec3 vN, vWorld;
${SUNLIGHT}${NOISE}
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  vec3 n = normalize(vN);
  // The ball is drawn round; the shadow is worked out on the slightly flattened Earth.
  vec3 p = vec3(n.xy, n.z * ${(1 - E2).toFixed(8)}) / sqrt(1. - ${E2.toFixed(8)} * n.z * n.z);
  float lon = atan(n.y, n.x) / 6.2831853, lat = asin(clamp(n.z, -1., 1.)) / 3.14159265;
  vec2 uv = vec2(lon + .5, lat + .5), gx = dFdx(uv), gy = dFdy(uv); gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5);
  vec3 day = linear(textureGrad(uDay, uv, gx, gy).rgb);
  if (uNearOn > 0.) {
    vec2 deg = vec2(lon * 360., lat * 180.), at = (deg - uBox.xy) / (uBox.zw - uBox.xy), e = min(at, 1. - at); float inside = smoothstep(0., .04, min(e.x, e.y)) * uNearOn;
    if (inside > 0.) day = mix(day, linear(textureGrad(uNear, at, gx * vec2(360., 180.) / (uBox.zw - uBox.xy), gy * vec2(360., 180.) / (uBox.zw - uBox.xy)).rgb), inside);
  }
  float sea = smoothstep(.02, .10, day.b - max(day.r, day.g) * .92);
  float up = dot(n, uAxis), z = dot(p, uAxis), l1 = uCone.x - z * uTan.x, l2 = uCone.y - z * uTan.y;
  float miss = length(uOff - vec2(dot(p, uEast), dot(p, uNorth)));
  float share = up > -.25 ? sunShare(2. * miss / (l1 + l2), (l1 - l2) / (l1 + l2)) : 1.;
  share = mix(1., share, uShade);
  vec3 view = normalize(uEye - n); float face = clamp(dot(view, n), 0., 1.);
  float lit = smoothstep(-.05, .16, up) * (.22 + .78 * clamp(up, 0., 1.));
  vec3 warm = mix(vec3(1., .72, .5), vec3(1.), smoothstep(0., .22, up));
  // Inside the shadow a trace of light still leaks in from the bright air around it.
  vec3 sun = lit * (warm * share + (1. - share) * vec3(.0045, .0055, .009) * uShade);
  vec3 c = day * 1.42 * sun + (day * .010 + vec3(.0010, .0016, .0034)) * (1. - lit);
  float cloud = uCloudOn > 0. ? uCloudOn * smoothstep(.16, .85, textureGrad(uCloud, uv, gx, gy).r) : 0.;
  c = mix(c, vec3(.74, .77, .82) * sun, cloud * .82);
  vec3 h = normalize(view + uAxis); c += sea * (1. - cloud) * pow(max(dot(n, h), 0.), 70.) * .30 * sun;
  // Blue air, thicker towards the edge.
  float haze = pow(1. - face, 2.6); c += vec3(.10, .24, .56) * (.07 + 1.0 * haze) * sun;
  float night = 1. - smoothstep(-.14, .06, up);
  if (uNightOn > 0.) c += linear(textureGrad(uNight, uv, gx, gy).rgb) * vec3(1.7, 1.2, .72) * night * uNightOn;
  if (uPin > 0.) { float d = acos(clamp(dot(n, uSpot), -1., 1.)) / max(uPin, 1e-4), w = fwidth(d); c = mix(c, vec3(3.4, 1.5, .28), smoothstep(1. + w, 1., d) * smoothstep(.62 - w, .62, d) + smoothstep(.26 + w, .26, d)); }
  gl_FragColor = vec4(c * uGlow, 1.);
}`

const AIR_FRAGMENT = /* glsl */`
precision highp float;
uniform vec3 uAxis, uEast, uNorth, uEye; uniform vec4 uCone; uniform vec2 uOff, uTan; uniform float uShade, uThick, uGlow; varying vec3 vN, vWorld;
${SUNLIGHT}
void main() {
  // Closest approach of this line of sight to the Earth's centre.
  vec3 at = vN * uThick, d = normalize(at - uEye), q = uEye - d * dot(uEye, d); float r = length(q); vec3 n = q / max(r, 1e-4);
  float high = max(r - 1., 0.) / (uThick - 1.), up = dot(n, uAxis);
  float share = mix(1., sunShare(2. * length(uOff - vec2(dot(n, uEast), dot(n, uNorth))) / (uCone.x + uCone.y), (uCone.x - uCone.y) / (uCone.x + uCone.y)), uShade * step(-.3, up));
  float a = exp(-high * 5.2) * (1. - high) * smoothstep(-.32, .3, up) * share;
  vec3 tint = mix(vec3(1.2, .5, .2), vec3(.24, .52, 1.15), smoothstep(-.18, .22, up));
  gl_FragColor = vec4(tint * a * .85 * uGlow, 1.);
}`

const MOON_FRAGMENT = /* glsl */`
precision highp float;
uniform sampler2D uMap; uniform float uGlow, uMapOn; varying vec3 vN, vWorld; varying vec2 vUv;
void main() { float up = -normalize(vWorld - vec3(-23481., 0., 0.)).x * normalize(vN).x; vec3 c = mix(vec3(.22), pow(texture2D(uMap, vUv).rgb, vec3(2.2)), uMapOn); gl_FragColor = vec4(c * (smoothstep(-.02, .5, up) * 2.3 + .012) * uGlow, 1.); }`

const CONE = {
  vertexShader: 'varying vec3 vN, vAt; varying float vS; void main() { vS = uv.y; vN = normalMatrix * normal; vec4 v = modelViewMatrix * vec4(position, 1.); vAt = v.xyz; gl_Position = projectionMatrix * v; }',
  fragmentShader: 'uniform vec3 uColour; uniform float uAlpha, uSoft; varying vec3 vN, vAt; varying float vS; void main() { float f = abs(dot(normalize(vN), normalize(vAt))); float a = uAlpha * mix(1., pow(f, 1.5), uSoft); if (a < .001) discard; gl_FragColor = vec4(uColour, a); }',
}

/** Two rings joined into a tube, for shadow cones. Runs along +x from the origin. */
function cone(from: number, to: number, long: number, colour: T.ColorRepresentation, alpha: number, soft: number) {
  const g = new T.CylinderGeometry(Math.max(to, 0), from, long, 72, 1, true); g.translate(0, long / 2, 0); g.rotateZ(-Math.PI / 2)
  const m = new T.Mesh(g, new T.ShaderMaterial({ ...CONE, uniforms: { uColour: { value: new T.Color(colour) }, uAlpha: { value: alpha }, uSoft: { value: soft } }, transparent: true, depthWrite: false, side: T.FrontSide }))
  m.frustumCulled = false
  return m
}

export type Camera = { eye: T.Vector3; look: T.Vector3; up: T.Vector3; fov: number; ax: number; ay: number }
export type SpaceState = {
  time: number
  /** NASA's numbers for this eclipse draw the shadow and its track; null uses the sky of the day. */
  eclipse: Elements | null
  camera: Camera
  /** 0..1 each */
  track: number
  cones: number
  /** The Earth's own shadow. */
  dusk: number
  chain: number
  orbit: number
  rays: number
  clouds: number
  night: number
  /** Extra glow on the lit Earth. */
  glow: number
  tilt: number
  /** Share of its true distance at which the Moon is drawn. */
  apart: number
  /** 1 lays the Moon's path flat for the year's shadows. */
  flat: number
  pin: { lat: number; lon: number } | null
  /** Radius of the pin on the ground, Earth radii. */
  pinSize: number
}

type Ray = { meeting: Meeting; level: Meeting; full: boolean; group: T.Group; core: Ribbon; veil: T.Mesh<T.BufferGeometry, T.ShaderMaterial> }

const HIT = '#ffb03a', MISS = '#7f9fd8'
/** Closer than this many Earth radii, at least the light outer shadow touches the ground. */
export const touches = (m: Meeting) => m.kind !== 'none'

export class Space implements Painter {
  readonly state: SpaceState
  readonly camera = new T.PerspectiveCamera(35, 1, .02, 900)
  readonly moonAt = new T.Vector3()
  private scene = new T.Scene()
  private earth = new T.Group()
  private globe: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private air: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private moon: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private umbra = cone(R_MOON, 0, umbraLength(R_MOON), '#8b98c9', .5, 0)
  private penumbra = cone(R_MOON, penumbraRadiusAt(R_MOON, 72), 72, '#8b98c9', .1, 1)
  private nightCone = cone(R_EARTH, umbraRadiusAt(R_EARTH, 74), 74, '#8b98c9', .16, 1)
  private chain: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>
  private track: { of: string; band: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; edges: Ribbon[] } | null = null
  private orbit: { of: string; line: Ribbon; plane: Ribbon } | null = null
  private rays: Ray[] = []
  private stars: T.Points | null = null
  private bright: T.ShaderMaterial | null = null
  private turn = new T.Matrix4()
  private size = new T.Vector2(1, 1)
  /** Newest ray first drawn. */
  shownRays = 0

  constructor(state: SpaceState) {
    this.state = state
    const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true
    const v3 = () => ({ value: new T.Vector3() }), f = (value = 0) => ({ value })
    const shadow = { uAxis: v3(), uEast: v3(), uNorth: v3(), uEye: v3(), uCone: { value: new T.Vector4(.53, -.01, 0, 0) }, uOff: { value: new T.Vector2(9, 9) }, uTan: { value: new T.Vector2(.0046, .0046) }, uShade: f(1), uGlow: f(1) }
    const ball = new T.SphereGeometry(1, 160, 96); ball.rotateX(Math.PI / 2)
    this.globe = new T.Mesh(ball, new T.ShaderMaterial({ vertexShader: EARTH_VERTEX, fragmentShader: EARTH_FRAGMENT, uniforms: { ...shadow, uDay: { value: blank }, uNight: { value: blank }, uCloud: { value: blank }, uNear: { value: blank }, uBox: { value: new T.Vector4(0, 0, 1, 1) }, uNearOn: f(), uCloudOn: f(), uNightOn: f(), uPin: f(), uSpot: v3() } }))
    this.air = new T.Mesh(ball, new T.ShaderMaterial({ vertexShader: `uniform float uThick; varying vec3 vN, vWorld; void main() { vN = normalize(position); vec4 w = modelMatrix * vec4(position * uThick, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: AIR_FRAGMENT, uniforms: { ...shadow, uThick: f(1.05) }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide }))
    this.air.renderOrder = -1
    this.earth.matrixAutoUpdate = false; this.earth.add(this.globe, this.air); this.scene.add(this.earth)
    this.moon = new T.Mesh(new T.SphereGeometry(R_MOON, 64, 40), new T.ShaderMaterial({ vertexShader: 'varying vec3 vN, vWorld; varying vec2 vUv; void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: MOON_FRAGMENT, uniforms: { uMap: { value: blank }, uMapOn: f(), uGlow: f(1) } }))
    this.scene.add(this.moon, this.umbra, this.penumbra, this.nightCone)
    this.chain = new T.InstancedMesh(new T.RingGeometry(.93, 1, 56), new T.ShaderMaterial({ vertexShader: 'varying float vAt; void main() { vec4 c = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); vAt = -instanceMatrix[3][0]; gl_Position = projectionMatrix * (c + vec4(position.xy, 0., 0.)); }', fragmentShader: 'uniform float uAlpha; varying float vAt; void main() { gl_FragColor = vec4(.62, .74, 1., clamp(uAlpha * 40. - vAt * .5, 0., 1.) * .6); }', uniforms: { uAlpha: f() }, transparent: true, depthWrite: false }), 29)
    this.chain.frustumCulled = false; this.scene.add(this.chain)
  }

  /** Pictures arrive one by one; the scene is already up and turning. */
  picture(name: 'day' | 'night' | 'cloud' | 'near' | 'moon', map: T.Texture, box?: [number, number, number, number]) {
    map.colorSpace = T.NoColorSpace; map.anisotropy = 8; map.wrapS = name === 'near' ? T.ClampToEdgeWrapping : T.RepeatWrapping
    if (name === 'moon') { this.moon.material.uniforms.uMap.value = map; this.moon.material.uniforms.uMapOn.value = 1; return }
    const u = this.globe.material.uniforms
    if (name === 'day') u.uDay.value = map
    if (name === 'night') { u.uNight.value = map; u.uNightOn.value = 1 }
    if (name === 'cloud') { u.uCloud.value = map; this.cloudy = true }
    if (name === 'near' && box) { u.uNear.value = map; u.uBox.value.set(...box); this.nearReady = true }
  }
  private cloudy = false
  private nearReady = false
  private nearIn = 0

  setStars(points: T.BufferGeometry) {
    this.bright = new T.ShaderMaterial({ depthWrite: false, depthTest: false, blending: T.AdditiveBlending, transparent: true, uniforms: { uRatio: { value: 1 } },
      vertexShader: 'attribute vec4 look; uniform float uRatio; varying vec3 vC; void main() { float b = pow(2.512, 2.2 - look.w); gl_PointSize = clamp(1.2 + .8 * sqrt(b), 1.3, 4.4) * uRatio; vC = look.rgb * clamp(.10 + .30 * b, .08, 1.2); gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * mat3(modelMatrix) * position, 1.); }',
      fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * exp(-d * d * 3.6) * (1. - smoothstep(.8, 1., d)), 1.); }' })
    this.stars = new T.Points(points, this.bright); this.stars.frustumCulled = false; this.stars.renderOrder = -10; this.stars.scale.setScalar(300); this.scene.add(this.stars)
  }
  /** Turn of the star map about the scene's vertical, so the Sun is where it belongs. */
  starTurn = 0

  /** Shadows of a year's new Moons, or its full Moons, kept on screen as they happen. `level` is the same year with the Moon's path laid flat. */
  setRays(list: readonly Meeting[], level: readonly Meeting[], full: boolean) {
    for (const r of this.rays) { this.scene.remove(r.group); r.core.dispose(); r.veil.geometry.dispose(); r.veil.material.dispose() }
    this.rays = list.map((meeting, i) => {
      const group = new T.Group()
      let core: Ribbon, veil: Ray['veil']
      if (full) {
        const ring = Array.from({ length: 49 }, (_, k) => { const a = k / 48 * Math.PI * 2; return new T.Vector3(Math.cos(a) * R_MOON, Math.sin(a) * R_MOON, 0) })
        core = new Ribbon(ring, { colour: MISS, width: 1.4, alpha: 1 }); veil = new T.Mesh(new T.SphereGeometry(R_MOON * .97, 32, 20), new T.ShaderMaterial({ ...CONE, uniforms: { uColour: { value: new T.Color(MISS) }, uAlpha: { value: .3 }, uSoft: { value: 0 } }, transparent: true, depthWrite: false }))
      } else {
        core = new Ribbon([new T.Vector3(), new T.Vector3(1, 0, 0)], { colour: MISS, width: 1.2, alpha: .6 })
        veil = cone(R_MOON, penumbraRadiusAt(R_MOON, 78), 78, MISS, .1, 1); veil.scale.x = 1 / 78
      }
      group.add(core.mesh, veil); group.visible = false; this.scene.add(group)
      return { meeting, level: level[i] ?? meeting, full, group, core, veil }
    })
  }
  private aimRays() {
    const { rays, flat, time } = this.state, from = new T.Vector3()
    this.shownRays = 0
    for (const r of this.rays) {
      const on = rays > .01 && time >= r.meeting.time - 60_000
      r.group.visible = on
      if (!on) continue
      this.shownRays++
      const hit = touches(flat > .5 ? r.level : r.meeting), age = (time - r.meeting.time) / 86_400_000, fresh = Math.exp(-Math.max(age, 0) / 4), colour = hit ? HIT : MISS
      from.lerpVectors(r.meeting.moon, r.level.moon, flat); r.group.position.copy(from)
      if (!r.full) {
        // A shadow that lands stops at the ground; the others run on into space.
        r.group.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), from.clone().add(new T.Vector3(23481, 0, 0)).normalize())
        r.group.scale.set(hit ? from.length() - .55 : 90, 1, 1)
      }
      r.core.look({ colour, width: hit ? 2 : 1.1, alpha: rays * (hit ? .95 : .35 + .6 * fresh) })
      const u = r.veil.material.uniforms; u.uColour.value.set(colour); u.uAlpha.value = rays * (r.full ? (hit ? .8 : .22 + .4 * fresh) : hit ? .20 * (1 - .72 * flat) : .055 + .2 * fresh)
    }
  }

  /** Where a point of the scene lands on the pane, in shares from the top left; null when behind or hidden by the Earth. */
  spotOn(point: T.Vector3): { x: number; y: number; hidden: boolean } | null {
    const p = point.clone().project(this.camera); if (p.z > 1) return null
    const eye = this.camera.position, d = point.clone().sub(eye), long = d.length(); d.divideScalar(long)
    const near = -eye.dot(d), off = eye.clone().addScaledVector(d, near).length(), hidden = off < .999 && near > 0 && near - Math.sqrt(1 - off * off) < long - .02
    return { x: p.x / 2 + .5, y: .5 - p.y / 2, hidden }
  }
  onGround(lat: number, lon: number, lift = 1.002) { const p = groundPoint(lat, lon); return new T.Vector3(p[0], p[1], p[2]).multiplyScalar(lift).applyMatrix4(this.turn) }

  /** Latitude and longitude under a point of the pane. */
  pick(x: number, y: number): { lat: number; lon: number } | null {
    const far = new T.Vector3(x * 2 - 1, 1 - y * 2, .5).unproject(this.camera), d = far.sub(this.camera.position).normalize(), eye = this.camera.position, b = eye.dot(d), root = b * b - eye.lengthSq() + 1
    if (root < 0) return null
    const p = eye.clone().addScaledVector(d, -b - Math.sqrt(root)).applyMatrix4(this.turn.clone().invert())
    return { lat: Math.asin(T.MathUtils.clamp(p.z, -1, 1)) * 180 / Math.PI, lon: Math.atan2(p.y, p.x) * 180 / Math.PI }
  }
  get turned() { return this.turn }

  /** Middle of the shadow on the ground, in the scene. */
  shadowSpot(time = this.state.time): T.Vector3 | null {
    if (!this.state.eclipse) return null
    const c = shadowCentre(shadowAt(this.state.eclipse, time))
    return c && vec(c.point).applyMatrix4(earthTurn(time))
  }

  private drawTrack() {
    const { eclipse, track, time } = this.state, key = eclipse?.id ?? ''
    if (this.track && this.track.of !== key) { this.earth.remove(this.track.band, ...this.track.edges.map(e => e.mesh)); this.track.band.geometry.dispose(); this.track.band.material.dispose(); this.track.edges.forEach(e => e.dispose()); this.track = null }
    if (!eclipse) return
    if (!this.track) {
      const { left, right, centre } = pathOf(ECLIPSES[eclipse.id], 220), n = left.length, at = new Float32Array(n * 6), step = new Float32Array(n * 2), index: number[] = [], out = (v: Vec) => v.map(c => c * 1.0015) as Vec
      for (let i = 0; i < n; i++) { at.set(out(left[i]), i * 6); at.set(out(right[i]), i * 6 + 3); step.set([i / (n - 1), i / (n - 1)], i * 2); if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2) }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('step1', new T.BufferAttribute(step, 1)); g.setIndex(index)
      const band = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uAlpha: { value: 0 }, uShadow: { value: new T.Vector3(9, 9, 9) } }, vertexShader: 'attribute float step1; uniform vec3 uShadow; varying float vS, vNear; void main() { vS = step1; vNear = distance(position, uShadow); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uAlpha; varying float vS, vNear; void main() { gl_FragColor = vec4(vec3(1., .52, .12) * uAlpha * .055 * smoothstep(.03, .16, vNear) * smoothstep(0., .03, vS) * smoothstep(1., .97, vS), 1.); }' }))
      const edges = [new Ribbon(left.map(out), { colour: HIT, width: 1.1, alpha: .7 }), new Ribbon(right.map(out), { colour: HIT, width: 1.1, alpha: .7 }), new Ribbon(centre.map(out), { colour: HIT, width: .8, alpha: .35, dash: 60 })]
      this.earth.add(band, ...edges.map(e => e.mesh)); this.track = { of: key, band, edges }
    }
    this.track.band.visible = track > .01; this.track.band.material.uniforms.uAlpha.value = track
    const c = shadowCentre(shadowAt(eclipse, time)); if (c) this.track.band.material.uniforms.uShadow.value.set(...c.point); else this.track.band.material.uniforms.uShadow.value.set(9, 9, 9)
    this.track.edges.forEach((e, i) => e.look({ alpha: track * (i < 2 ? .5 : .2) }))
  }

  private drawOrbit() {
    const { time, tilt, orbit } = this.state
    if (orbit <= .002) { if (this.orbit) { this.orbit.line.mesh.visible = this.orbit.plane.mesh.visible = false } return }
    const month = Math.round(time / 86_400_000 / 9), key = `${month},${tilt.toFixed(3)}`
    if (this.orbit?.of !== key) {
      if (this.orbit) { this.scene.remove(this.orbit.line.mesh); this.orbit.line.dispose() }
      const mid = month * 9 * 86_400_000, points = Array.from({ length: 121 }, (_, i) => placeAt(mid + (i / 120 - .5) * 29.530589 * 86_400_000, tilt).moon)
      points[120].copy(points[0])
      const line = new Ribbon(points, { colour: '#aebfe6', width: 1.2, alpha: .7 })
      const plane = this.orbit?.plane ?? new Ribbon(Array.from({ length: 121 }, (_, i) => new T.Vector3(Math.cos(i / 60 * Math.PI) * 66, 0, Math.sin(i / 60 * Math.PI) * 66)), { colour: '#8a93a8', width: .9, alpha: .4, dash: 90 })
      this.scene.add(line.mesh, plane.mesh); this.orbit = { of: key, line, plane }
    }
    this.orbit.line.look({ alpha: orbit * .75 }); this.orbit.plane.look({ alpha: orbit * .4 })
  }

  paint({ gl, target, width, height, ratio }: Brush, delta: number) {
    const s = this.state, { camera: c } = s, cam = this.camera
    cam.fov = c.fov; cam.aspect = width / height; cam.position.copy(c.eye); cam.up.copy(c.up); cam.lookAt(c.look)
    cam.setViewOffset(width, height, -(c.ax - .5) * width, -(c.ay - .5) * height, width, height); cam.updateMatrixWorld()
    this.size.set(width / ratio, height / ratio)
    earthTurn(s.time, this.turn); this.earth.matrix.copy(this.turn); this.earth.matrixWorldNeedsUpdate = true
    const place = placeAt(s.time, s.tilt), g = this.globe.material.uniforms, back = this.turn.clone().invert()
    const drop: Shadow = s.eclipse ? shadowAt(s.eclipse, s.time) : this.dayShadow(place.moon, place.sun, back)
    g.uAxis.value.set(...drop.axis); g.uEast.value.set(...drop.east); g.uNorth.value.set(...drop.north); g.uCone.value.set(drop.l1, drop.l2, 0, 0); g.uOff.value.set(drop.x, drop.y); g.uTan.value.set(drop.f1, drop.f2)
    g.uEye.value.copy(cam.position).applyMatrix4(back); g.uGlow.value = s.glow
    // At new Moon the shadow faces the day side; at any other time there is none.
    g.uShade.value = place.moon.x < 0 || s.eclipse ? 1 : 0
    this.nearIn = T.MathUtils.damp(this.nearIn, this.nearReady && s.eclipse?.id === '2027' ? 1 : 0, 3, delta); g.uNearOn.value = this.nearIn
    g.uCloudOn.value = this.cloudy ? s.clouds : 0; g.uNightOn.value = s.night
    if (s.pin) { const p = groundPoint(s.pin.lat, s.pin.lon), l = Math.hypot(...p); g.uSpot.value.set(p[0] / l, p[1] / l, p[2] / l); g.uPin.value = s.pinSize } else g.uPin.value = 0
    this.moonAt.copy(place.moon).multiplyScalar(s.apart)
    const far = cam.position.length(); this.air.material.uniforms.uThick.value = T.MathUtils.clamp(1.02 + far * .006, 1.03, 1.12)
    this.moon.position.copy(this.moonAt); this.moon.lookAt(0, 0, 0); this.moon.rotateY(-Math.PI / 2)
    const axis = place.moon.clone().add(new T.Vector3(place.sun, 0, 0)), sunMoon = axis.length(); axis.divideScalar(sunMoon)
    const across = new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), axis)
    for (const m of [this.umbra, this.penumbra]) { m.position.copy(this.moonAt); m.quaternion.copy(across) }
    this.umbra.scale.set(umbraLength(R_MOON, sunMoon) / umbraLength(R_MOON), 1, 1)
    this.umbra.material.uniforms.uAlpha.value = s.cones * .62; this.umbra.visible = s.cones > .01
    this.penumbra.material.uniforms.uAlpha.value = s.cones * .15; this.penumbra.visible = s.cones > .01
    this.nightCone.material.uniforms.uAlpha.value = s.dusk * .2; this.nightCone.visible = s.dusk > .01
    this.chain.visible = s.chain > .01; this.chain.material.uniforms.uAlpha.value = s.chain
    if (this.chain.visible) { const m = new T.Matrix4(), gap = place.moon.length() / 30.2, d = place.moon.clone().normalize(); for (let i = 0; i < 29; i++) this.chain.setMatrixAt(i, m.makeTranslation(d.x * (i + 1) * gap, d.y * (i + 1) * gap, d.z * (i + 1) * gap)); this.chain.instanceMatrix.needsUpdate = true }
    this.drawTrack(); this.drawOrbit()
    this.aimRays()
    for (const r of [...(this.track?.edges ?? []), ...(this.orbit ? [this.orbit.line, this.orbit.plane] : []), ...this.rays.map(r => r.core)]) r.pane = this.size
    if (this.stars && this.bright) { this.bright.uniforms.uRatio.value = ratio; this.stars.rotation.y = this.starTurn }
    gl.setRenderTarget(target); gl.render(this.scene, cam)
  }

  /** Besselian elements straight from the positions of the day. */
  private dayShadow(moon: T.Vector3, sun: number, back: T.Matrix4): Shadow {
    const axis = new T.Vector3(-sun, 0, 0).sub(moon).normalize(), a = axis.clone().transformDirection(back), east = new T.Vector3(-a.y, a.x, 0).normalize(), north = a.clone().cross(east), m = moon.clone().applyMatrix4(back), along = m.dot(a)
    const far = sun - along, f2 = (109.245 - R_MOON) / far, f1 = (109.245 + R_MOON) / far
    return { x: m.dot(east), y: m.dot(north), l1: R_MOON + along * f1, l2: -(R_MOON - along * f2), f1, f2, axis: a.toArray() as Vec, east: east.toArray() as Vec, north: north.toArray() as Vec }
  }

  dispose() {
    this.setRays([], [], false)
    this.scene.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose?.() })
  }
}

export const kmOf = (units: number) => units * KM_PER_UNIT
