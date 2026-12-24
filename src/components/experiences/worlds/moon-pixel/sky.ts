/** The real sky: the naked-eye stars where they are, and the Milky Way behind them. */
import * as T from 'three'
import type { Pictures } from './stage'

const TILT = 23.4393 * Math.PI / 180
/** The road leaves the Sun towards ecliptic longitude 262 degrees, so the heart of the Milky Way is ahead. */
const AHEAD = 262 * Math.PI / 180
export class Sky {
  readonly group = new T.Group()
  private inner = new T.Group()
  private band: T.ShaderMaterial
  private dots: T.ShaderMaterial
  private points?: T.Points
  private ball = new T.SphereGeometry(1, 48, 24)
  private closed = false
  constructor(private pictures: Pictures, private map: string) {
    this.band = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: { uMap: { value: null }, uReady: { value: 0 }, uPower: { value: 1 } },
      vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`uniform sampler2D uMap; uniform float uReady, uPower; varying vec3 vAt;
void main() {
  vec3 d = normalize(vAt); float c = ${Math.cos(TILT).toFixed(7)}, s = ${Math.sin(TILT).toFixed(7)};
  vec3 q = vec3(d.x, -d.z * c - d.y * s, -d.z * s + d.y * c);
  vec3 light = textureLod(uMap, vec2(fract(.5 - atan(q.y, q.x) / 6.2831853), .5 - asin(clamp(q.z, -1., 1.)) / 3.14159265), 0.).rgb;
  light = max(mix(vec3(dot(light, vec3(.3, .5, .2))), light, .85) * vec3(1.04, 1., .93) - .012, 0.);
  gl_FragColor = vec4(vec3(.0009, .0012, .0019) + light * mix(.05, .22, smoothstep(.02, .5, light.g)) * uReady * uPower, 1.);
}` })
    this.dots = new T.ShaderMaterial({ depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { uRatio: { value: 1 }, uPower: { value: 1 } },
      vertexShader: /* glsl */`attribute vec4 look; uniform float uRatio, uPower; varying vec3 vColour;
void main() {
  float bright = pow(2.512, 2.2 - look.w);
  gl_PointSize = clamp(1.3 + .9 * sqrt(bright), 1.5, 5.) * uRatio;
  vColour = look.rgb * clamp(.30 + .9 * bright, .2, 3.) * uPower;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
      fragmentShader: 'varying vec3 vColour; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColour * exp(-d * d * 3.6) * (1. - smoothstep(.8, 1., d)), 1.); }' })
    const back = new T.Mesh(this.ball, this.band); back.renderOrder = -20; back.frustumCulled = false; this.inner.add(back)
    this.inner.rotation.y = Math.PI / 2 - AHEAD; this.group.add(this.inner); this.group.scale.setScalar(200)
    fetch('/assets/solar-system/v2/stars.bin').then(r => { if (!r.ok) throw new Error('stars'); return r.arrayBuffer() }).then(b => { if (!this.closed) this.fill(new Uint8Array(b)) }).catch(() => {})
  }
  private fill(data: Uint8Array) {
    const n = Math.floor(data.length / 6), position = new Float32Array(n * 3), look = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const o = i * 6, ra = (data[o] * 256 + data[o + 1]) / 65535 * 2 * Math.PI, dec = ((data[o + 2] * 256 + data[o + 3]) / 65535 - .5) * Math.PI, mag = data[o + 4] / 255 * 7.5 - 1.5, bv = data[o + 5] / 255 * 2.4 - .4
      const x = Math.cos(dec) * Math.cos(ra), y = Math.cos(dec) * Math.sin(ra), z = Math.sin(dec), warm = Math.min(1, Math.max(0, (bv + .2) / 1.8))
      position.set([x, -y * Math.sin(TILT) + z * Math.cos(TILT), -(y * Math.cos(TILT) + z * Math.sin(TILT))], i * 3)
      look.set([.72 + .28 * Math.min(1, warm * 2.4), .82 + .1 * Math.sin(warm * 3), 1 - .5 * Math.max(0, warm - .25), mag], i * 4)
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(position, 3)); g.setAttribute('look', new T.BufferAttribute(look, 4))
    this.points = new T.Points(g, this.dots); this.points.renderOrder = -19; this.points.frustumCulled = false; this.inner.add(this.points)
  }
  update(eye: T.Vector3, ratio: number, power: number) {
    const map = this.pictures.get(this.map), u = this.band.uniforms
    this.group.position.copy(eye); this.dots.uniforms.uRatio.value = ratio; this.dots.uniforms.uPower.value = power; u.uPower.value = power
    if (map) { u.uMap.value = map; u.uReady.value = Math.min(1, u.uReady.value + .03) }
  }
  dispose() { this.closed = true; this.ball.dispose(); this.band.dispose(); this.dots.dispose(); this.points?.geometry.dispose() }
}
