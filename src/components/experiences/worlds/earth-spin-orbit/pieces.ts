/** What stands around the Earth: stars, the Sun, its path, the axis, a circle of latitude and the dial of hours. */
import * as T from 'three'
import { FINISH, NOISE } from './glsl'
import { AU_KM, sunAt } from './model'

const RAD = Math.PI / 180
const ADD = { transparent: true, depthWrite: false, blending: T.AdditiveBlending } as const
export const GOLD = '#ffc873'

/**
 * The scene seen from north of the Earth's path: y points north of it, x is where
 * the Sun stands in June as seen from here, z where it stands in March. The axis
 * leans towards x all year.
 */
export const sunWay = (lon: number, out: T.Vector3) => out.set(Math.sin(lon * RAD), 0, Math.cos(lon * RAD))
/** Puts local y on the pole and local x on the March equinox point, so an angle about y is a right ascension. */
export function leanTo(tilt: number, out: T.Quaternion) {
  const s = Math.sin(tilt * RAD), c = Math.cos(tilt * RAD)
  return out.setFromRotationMatrix(basis.makeBasis(ax.set(0, 0, 1), ay.set(s, c, 0), az.set(-c, s, 0)))
}
const basis = new T.Matrix4(), ax = new T.Vector3(), ay = new T.Vector3(), az = new T.Vector3()

const EPS = 23.4393 * RAD
/** Right ascension and declination in radians to the scene. */
const fromSky = (ra: number, dec: number): [number, number, number] => {
  const x = Math.cos(dec) * Math.cos(ra), y = Math.cos(dec) * Math.sin(ra), z = Math.sin(dec)
  return [y * Math.cos(EPS) + z * Math.sin(EPS), z * Math.cos(EPS) - y * Math.sin(EPS), x]
}
/** The naked-eye stars: `at` in the scene's frame and `sky` as a plain equatorial direction, plus colour and brightness. */
export function starGeometry(data: Uint8Array): T.BufferGeometry {
  const n = Math.floor(data.length / 6), at = new Float32Array(n * 3), look = new Float32Array(n * 4), equator = new Float32Array(n * 3), colour = new T.Color()
  for (let i = 0; i < n; i++) {
    const o = i * 6, ra = (data[o] * 256 + data[o + 1]) / 65535 * 2 * Math.PI, dec = ((data[o + 2] * 256 + data[o + 3]) / 65535 - .5) * Math.PI
    const mag = data[o + 4] / 255 * 7.5 - 1.5, warm = Math.min(1, Math.max(0, (data[o + 5] / 255 * 2.4 - .2) / 1.8))
    at.set(fromSky(ra, dec), i * 3); equator.set([Math.cos(dec) * Math.cos(ra), Math.sin(dec), -Math.cos(dec) * Math.sin(ra)], i * 3)
    colour.setRGB(.72 + .28 * Math.min(1, warm * 2.4), .82 + .1 * Math.sin(warm * 3), 1 - .5 * Math.max(0, warm - .25))
    look.set([colour.r, colour.g, colour.b, mag], i * 4)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(at, 3)); geometry.setAttribute('look', new T.BufferAttribute(look, 4)); geometry.setAttribute('sky', new T.BufferAttribute(equator, 3))
  return geometry
}
export const starMaterial = () => new T.ShaderMaterial({
  depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { uRatio: { value: 1 }, uPower: { value: 1 } },
  vertexShader: /* glsl */`
attribute vec4 look; uniform float uRatio, uPower; varying vec3 vColour;
void main() {
  float bright = pow(2.512, 2.2 - look.w);
  gl_PointSize = clamp(1.5 + 1.0 * sqrt(bright), 1.7, 5.2) * uRatio;
  vColour = look.rgb * clamp(.55 + .7 * bright, .45, 1.9) * uPower;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
  fragmentShader: 'varying vec3 vColour; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColour * exp(-d * d * 3.6) * (1. - smoothstep(.8, 1., d)), 1.);\n#include <colorspace_fragment>\n}',
})
/** Deep blue rather than black, with the Milky Way in its real place. `uWarm` is the glow of the Sun across the picture. */
export const skyMaterial = () => new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { uMap: { value: null }, uReady: { value: 0 }, uSun: { value: new T.Vector3(1, 0, 0) }, uWarm: { value: 0 } },
  vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`
uniform sampler2D uMap; uniform float uReady, uWarm; uniform vec3 uSun; varying vec3 vAt;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  vec3 d = normalize(vAt); const float c = ${Math.cos(EPS).toFixed(7)}, s = ${Math.sin(EPS).toFixed(7)};
  vec3 q = vec3(d.z, d.x * c - d.y * s, d.x * s + d.y * c);
  vec2 at = vec2(fract(.5 - atan(q.y, q.x) / 6.2831853), .5 - asin(clamp(q.z, -1., 1.)) / 3.14159265);
  vec3 light = textureLod(uMap, at, 0.).rgb; light = mix(vec3(dot(light, vec3(.3, .5, .2))), light, .35);
  float near = dot(d, uSun) * .5 + .5;
  vec3 deep = mix(vec3(.0050, .0105, .0270), vec3(.0095, .0215, .0510), pow(near, 1.4));
  // Round the year the picture is warm, like lamplight on a brown wall, and the Milky Way steps back.
  deep = mix(deep, mix(vec3(.0150, .0088, .0078), vec3(.0400, .0215, .0140), pow(1. - abs(d.y + .42), 3.)), uWarm); light *= 1. - .6 * uWarm;
  gl_FragColor = vec4(deep + light * light * vec3(.036, .042, .060) * uReady + uWarm * vec3(.012, .006, .002) * pow(near, 5.), 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grain(gl_FragCoord.xy) - .5) / 255.;
}` })

export class SunBall {
  readonly group = new T.Group()
  private ball: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  private glare: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  constructor() {
    this.ball = new T.Mesh(new T.SphereGeometry(1, 64, 40), new T.ShaderMaterial({
      transparent: true, uniforms: { uTime: { value: 0 } }, // drawn after its own glare
      vertexShader: 'varying vec3 vN, vV, vP; void main() { vP = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: /* glsl */`
uniform float uTime; varying vec3 vN, vV, vP; ${NOISE}
void main() {
  float mu = max(dot(normalize(vN), normalize(vV)), 0.);
  float cells = noise(vP * 26. + uTime * .16) * .55 + noise(vP * 60. - uTime * .2) * .3, spots = smoothstep(.62, .8, fbm(vP * 3.4 + 2.));
  vec3 c = mix(vec3(1., .30, .035), vec3(1., .66, .20), pow(mu, .6)) * (.66 + .72 * cells + .5 * spots) * (.45 + .55 * pow(mu, .5)) * 2.1;
  gl_FragColor = vec4(c, 1.);${FINISH}
}` }))
    this.glare = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      ...ADD, depthTest: false, uniforms: { uDisc: { value: .1 }, uPower: { value: 1 } },
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`
uniform float uDisc, uPower; varying vec2 vAt;
void main() {
  float r = length(vAt), o = max(r - uDisc, 0.) / (1. - uDisc), a = atan(vAt.y, vAt.x); if (r > 1.) discard;
  float rays = .84 + .16 * sin(a * 6. + .6) * sin(a * 11. + 2.);
  float glow = (exp(-o * 34.) * .80 + exp(-o * 10.) * .30 * rays + exp(-o * 3.6) * .070) * pow(1. - o, 1.6) * smoothstep(uDisc * .55, uDisc * 1.02, r);
  gl_FragColor = vec4(mix(vec3(1., .74, .40), vec3(1., .46, .16), smoothstep(0., .30, o)) * glow * uPower, 1.);
  #include <colorspace_fragment>
}` }))
    this.ball.renderOrder = -4; this.glare.renderOrder = -5
    this.group.add(this.ball, this.glare)
  }
  update(camera: T.Camera, radius: number, spread: number, show: number, seconds: number) {
    this.group.visible = show > .003; if (!this.group.visible) return
    this.ball.scale.setScalar(radius * show); this.ball.material.uniforms.uTime.value = seconds
    this.glare.scale.setScalar(spread); this.glare.quaternion.copy(camera.quaternion)
    this.glare.material.uniforms.uDisc.value = radius * show / spread; this.glare.material.uniforms.uPower.value = show
  }
  dispose() { for (const m of [this.ball, this.glare]) { m.geometry.dispose(); m.material.dispose() } }
}

/** Where the Earth is, seen from the Sun, when the average distance is 1. The path keeps its true, barely oval shape. */
export function earthFromSun(epoch: number, out: T.Vector3) { const s = sunAt(epoch); return sunWay(s.lon, out).multiplyScalar(-s.km / AU_KM) }
export function orbitRibbon(): T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
  const N = 360, at: number[] = [], side: number[] = [], turn: number[] = [], index: number[] = [], start = Date.UTC(2026, 0, 1), p = new T.Vector3()
  for (let i = 0; i <= N; i++) {
    earthFromSun(start + i / N * 365.2596 * 864e5, p)
    for (const s of [-1, 1]) { at.push(p.x, 0, p.z); side.push(s); turn.push(Math.atan2(p.x, p.z)) }
    if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('side', new T.Float32BufferAttribute(side, 1)); g.setAttribute('turn', new T.Float32BufferAttribute(turn, 1)); g.setIndex(index)
  const mesh = new T.Mesh(g, new T.ShaderMaterial({
    ...ADD, side: T.DoubleSide, uniforms: { uWide: { value: .01 }, uHere: { value: 0 }, uShow: { value: 0 } },
    vertexShader: 'attribute float side, turn; uniform float uWide; varying float vSide, vTurn; void main() { vSide = side; vTurn = turn; vec3 p = position + normalize(position) * side * uWide; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: /* glsl */`
uniform float uHere, uShow; varying float vSide, vTurn;
void main() {
  float behind = mod(uHere - vTurn, 6.2831853) / 6.2831853, core = 1. - smoothstep(.25, 1., abs(vSide));
  vec3 c = mix(vec3(.26, .42, .72), vec3(1., .68, .30), exp(-behind * 3.2)) * (.50 + .8 * exp(-behind * 3.2));
  gl_FragColor = vec4(c * core * uShow, 1.);
  #include <colorspace_fragment>
}` }))
  mesh.frustumCulled = false; mesh.renderOrder = -3
  return mesh
}

/** The rod through the poles, and an arc that shows how far it leans from upright. */
export class Axis {
  readonly rod = new T.Group()
  readonly lean = new T.Group()
  private gold = new T.ShaderMaterial({
    transparent: true, uniforms: { uShow: { value: 1 } },
    vertexShader: 'varying vec3 vN, vV; void main() { vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
    fragmentShader: 'uniform float uShow; varying vec3 vN, vV; void main() { float f = max(dot(normalize(vN), normalize(vV)), 0.); gl_FragColor = vec4(mix(vec3(.72, .42, .16), vec3(1., .86, .58), pow(f, 1.6)), uShow); }',
  })
  private faint = new T.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: .5, toneMapped: false, depthWrite: false })
  private arc: T.Mesh<T.RingGeometry, T.ShaderMaterial>
  private parts: T.Mesh[]
  private north: T.Mesh
  constructor() {
    const north = new T.Mesh(new T.CapsuleGeometry(.0105, .5, 6, 14), this.gold), south = new T.Mesh(new T.CapsuleGeometry(.0105, .34, 6, 14), this.gold)
    north.position.y = 1.24; south.position.y = -1.16
    this.rod.add(north, south); this.north = north
    const plumb = new T.Mesh(new T.CylinderGeometry(.006, .006, .44, 8), this.faint); plumb.position.y = 1.23
    this.arc = new T.Mesh(new T.RingGeometry(1.33, 1.352, 90, 1, 0, Math.PI / 2), new T.ShaderMaterial({
      ...ADD, side: T.DoubleSide, uniforms: { uTilt: { value: 0 }, uShow: { value: 1 } },
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uTilt, uShow; varying vec3 vP; void main() { if (atan(vP.x, vP.y) > uTilt) discard; gl_FragColor = vec4(vec3(1., .80, .50) * .85 * uShow, 1.); }',
    }))
    this.lean.add(plumb, this.arc); this.parts = [north, south, plumb]
    for (const m of [...this.parts, this.arc]) m.renderOrder = 3
  }
  /** `thick` keeps the rod readable when the Earth is small on screen. */
  update(tilt: number, show: number, leaning: number, thick: number) {
    this.rod.visible = show > .01; const long = .62 + .38 * leaning; this.north.scale.y = long; this.north.position.y = .99 + .25 * long
    this.gold.uniforms.uShow.value = show
    for (const m of this.parts) { m.scale.x = thick; m.scale.z = thick }
    this.lean.visible = leaning > .01; this.faint.opacity = .5 * leaning
    this.arc.material.uniforms.uTilt.value = tilt * RAD; this.arc.material.uniforms.uShow.value = leaning
  }
  dispose() { for (const m of [...this.parts, this.arc]) m.geometry.dispose(); this.gold.dispose(); this.faint.dispose(); this.arc.material.dispose() }
}

/** A circle of latitude: gold in daylight and blue in the dark, or only the stretch just travelled. */
export function latitudeRibbon(): T.Mesh<T.BufferGeometry, T.ShaderMaterial> {
  const N = 240, turn: number[] = [], side: number[] = [], index: number[] = []
  for (let i = 0; i <= N; i++) { for (const s of [-1, 1]) { turn.push(i / N); side.push(s) } if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(turn.length * 3), 3)); g.setAttribute('turn', new T.Float32BufferAttribute(turn, 1)); g.setAttribute('side', new T.Float32BufferAttribute(side, 1)); g.setIndex(index)
  const mesh = new T.Mesh(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { uLat: { value: 0 }, uWide: { value: .01 }, uFrom: { value: 0 }, uSweep: { value: Math.PI * 2 }, uSun: { value: new T.Vector3(1, 0, 0) }, uShow: { value: 0 }, uFade: { value: 0 } },
    vertexShader: /* glsl */`
attribute float turn, side; uniform float uLat, uWide, uFrom, uSweep; varying float vSide, vTurn; varying vec3 vP;
void main() {
  float a = uFrom + turn * uSweep, b = uLat + side * uWide; vSide = side; vTurn = turn;
  vP = vec3(cos(b) * cos(a), sin(b), -cos(b) * sin(a)); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP * 1.007, 1.);
}`,
    fragmentShader: /* glsl */`
uniform vec3 uSun; uniform float uShow, uFade; varying float vSide, vTurn; varying vec3 vP;
void main() {
  float lit = smoothstep(-.02, .02, dot(vP, uSun) + .0145), core = 1. - smoothstep(.45, 1., abs(vSide));
  gl_FragColor = vec4(mix(vec3(.45, .62, 1.), vec3(1., .80, .42), lit), core * uShow * mix(.62, 1., lit) * mix(1., pow(vTurn, 1.4), uFade));
}` }))
  mesh.frustumCulled = false; mesh.renderOrder = 2
  return mesh
}

/** Twenty-four hours laid round the equator and fixed to the Sun: noon faces it, midnight looks away. */
export class Dial {
  readonly mesh: T.Mesh<T.RingGeometry, T.ShaderMaterial>
  private strip: T.CanvasTexture
  static readonly inner = 1.24
  static readonly outer = 1.60
  constructor(words: Record<number, string>) {
    const canvas = document.createElement('canvas'), W = canvas.width = 4096, H = canvas.height = 128, c = canvas.getContext('2d')!
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'
    for (let hour = 0; hour < 24; hour++) {
      const x = ((hour + 12) % 24) / 24 * W, big = hour % 6 === 0
      const text = words[hour] ? `${hour}  ${words[hour]}` : String(hour), font = (px: number) => { c.font = `${big ? 600 : 500} ${px}px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif` }
      font(big ? 74 : 54); if (big) font(Math.min(74, Math.floor(74 * 270 / c.measureText(text).width))) // room for the hours on either side
      c.globalAlpha = big ? 1 : .82
      for (const at of [x, x + W]) c.fillText(text, at, H * .54)
    }
    this.strip = new T.CanvasTexture(canvas); this.strip.wrapS = T.RepeatWrapping; this.strip.anisotropy = 8; this.strip.generateMipmaps = true; this.strip.minFilter = T.LinearMipmapLinearFilter
    const geometry = new T.RingGeometry(Dial.inner, Dial.outer, 180, 1); geometry.rotateX(-Math.PI / 2)
    this.mesh = new T.Mesh(geometry, new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uStrip: { value: this.strip }, uShow: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`
uniform sampler2D uStrip; uniform float uShow; varying vec3 vP;
void main() {
  // Zero towards the Sun, growing eastwards: hour = 12 + 24 * turn.
  float turn = atan(-vP.z, vP.x) / 6.2831853, r = (length(vP.xz) - ${Dial.inner.toFixed(2)}) / ${(Dial.outer - Dial.inner).toFixed(2)};
  float day = cos(turn * 6.2831853), wr = fwidth(r), hour = turn * 24.;
  vec3 base = mix(vec3(.10, .16, .40), vec3(.98, .72, .30), smoothstep(-.35, .55, day)); base = mix(base, vec3(.95, .42, .22), exp(-pow(day / .20, 2.)) * .75);
  float body = mix(.40, .62, smoothstep(-.3, .6, day)) * smoothstep(0., wr * 1.5, r) * smoothstep(0., wr * 1.5, 1. - r);
  float rims = (1. - smoothstep(0., wr * 1.6, abs(r - .015))) + (1. - smoothstep(0., wr * 1.6, abs(r - .985)));
  float near = abs(fract(hour * 1. + .5) - .5) , ww = max(fwidth(hour * 1.), 1e-5); if (ww > .5) ww = .02;
  float tick = (1. - smoothstep(ww * .6, ww * 1.6, near)) * step(.80, r);
  vec2 at = vec2(turn, clamp((r - .10) / .66, 0., 1.)); vec2 dx = dFdx(at), dy = dFdy(at); dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
  float ink = textureGrad(uStrip, vec2(fract(at.x), 1. - at.y), dx, dy).a * step(.10, r) * step(r, .76);
  vec3 bright = mix(vec3(.72, .82, 1.), vec3(1., .97, .88), smoothstep(-.3, .4, day));
  vec3 c = base * .85; c = mix(c, bright, clamp(ink + tick * .8, 0., 1.));
  gl_FragColor = vec4(c, clamp(body + rims * .5 + ink * .95 + tick * .7, 0., 1.) * uShow);
}` }))
    this.mesh.renderOrder = 3
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.strip.dispose() }
}
