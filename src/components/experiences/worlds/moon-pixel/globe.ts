/** One planet or the Moon, at radius 1: the ball, the air at its edge, Saturn's rings. Maps are the site's own copies, see SOURCE.md. */
import * as T from 'three'
import { BODIES, clamp, type BodyId } from './model'
import type { Pictures } from './stage'

const HOME = '/assets/solar-system/v2/'
type Look = { skin: 'map' | 'earth' | 'venus' | 'uranus' | 'neptune'; small?: string; large?: string; tone: string; air: [string, number]; tilt: number; face: number; hours: number; gas?: boolean; gain?: number }
const LOOKS: Record<BodyId, Look> = {
  mercury: { skin: 'map', small: 'mercury-1k', large: 'mercury-2k', tone: '#857a70', air: ['#000000', 0], tilt: 0, face: .55, hours: 1400 },
  venus: { skin: 'venus', tone: '#e6cfa0', air: ['#f6dfae', .75], tilt: 177, face: 0, hours: 5800, gas: true },
  earth: { skin: 'earth', small: 'earth-1k', large: '/assets/solar-system/earth-bmng-4k.webp', tone: '#24466b', air: ['#5aa2ff', 1.15], tilt: 23.4, face: .61, hours: 24 },
  mars: { skin: 'map', small: 'mars-1k', large: 'mars-3k', tone: '#b06a43', air: ['#e8b38c', .4], tilt: 25, face: .08, hours: 24.6 },
  jupiter: { skin: 'map', small: 'jupiter-1k', large: 'jupiter-2k', tone: '#bfa583', air: ['#e2c9a6', .35], tilt: 3.1, face: .88, hours: 9.9, gas: true },
  saturn: { skin: 'map', small: 'saturn-1k', large: 'saturn-2k', tone: '#d8c08d', air: ['#f0dba8', .35], tilt: 26.7, face: 0, hours: 10.7, gas: true },
  uranus: { skin: 'uranus', tone: '#b7dcdf', air: ['#c5f0f2', .5], tilt: 97.8, face: 0, hours: 17, gas: true },
  neptune: { skin: 'neptune', tone: '#9cc6de', air: ['#a9dcf7', .6], tilt: 28.3, face: 0, hours: 16, gas: true },
  moon: { skin: 'map', small: 'moon-1k', large: 'moon-2k', tone: '#8d877e', air: ['#000000', 0], tilt: 1.5, face: .75, hours: 656 },
}
const RING = [74000, 141000]

const NOISE = /* glsl */`
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`
const SKINS = {
  map: 'vec3 albedo = mix(uTone, texture2D(uMap, vUv).rgb, uReady);',
  earth: 'vec3 albedo = mix(uTone, texture2D(uMap, vUv).rgb, uReady); albedo = mix(vec3(dot(albedo, vec3(.3, .6, .1))), albedo, .96) * vec3(1., 1.03, .98); albedo += vec3(-.004, .010, .006) * smoothstep(.01, .05, albedo.b - max(albedo.r, albedo.g));',
  venus: /* glsl */`vec3 q = vLocal; q.y *= 2.3; q.xz *= .8; vec3 bend = vec3(fbm(q * 1.6 + 3.), 0., fbm(q * 1.6 + 9.)) - .5;
    float streak = fbm(vec3(q.x, q.y * 2.2, q.z) * 1.9 + bend * 2.4 + abs(vLocal.y) * vec3(1.4, 0., -.8));
    vec3 albedo = mix(vec3(.72, .53, .29), vec3(.97, .87, .66), smoothstep(.22, .72, streak));`,
  uranus: /* glsl */`float band = vLocal.y; vec3 albedo = mix(vec3(.47, .75, .79), vec3(.75, .90, .90), smoothstep(.35, .95, band));
    albedo *= 1. + .02 * sin(band * 21.) + .02 * (fbm(vec3(vLocal.xz * 1.2, vLocal.y * 14.)) - .5);`,
  neptune: /* glsl */`float lat = vLocal.y, stir = fbm(vec3(vLocal.x * 2., lat * 9., vLocal.z * 2.));
    vec3 albedo = mix(vec3(.33, .60, .77), vec3(.46, .73, .86), .5 + .5 * sin(lat * 9. + stir * 2.6)); albedo *= .93 + .14 * stir; albedo *= 1. - .16 * smoothstep(.55, .8, -lat);
    vec2 storm = vec2(atan(vLocal.z, vLocal.x) + 1.1, (lat + .34) * 2.6); albedo *= 1. - .30 * exp(-dot(storm, storm) * 26.);
    float wisp = fbm(vec3(vLocal.x * 5., lat * 34., vLocal.z * 5.) + stir), where = exp(-pow(abs(lat + .47) * 15., 2.)) + .8 * exp(-pow(abs(lat + .24) * 20., 2.));
    albedo = mix(albedo, vec3(.95, .98, 1.), smoothstep(.56, .74, wisp) * where * .75);`,
}
const VERTEX = /* glsl */`varying vec2 vUv; varying vec3 vN, vLocal, vView;
void main() { vUv = vec2(uv.x, 1. - uv.y); vLocal = position; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.); vView = isOrthographic ? vec3(0., 0., 1.) : -mv.xyz; gl_Position = projectionMatrix * mv; }`

let ball: T.SphereGeometry | undefined, flat: T.PlaneGeometry | undefined
export class Globe {
  readonly group = new T.Group()
  /** Tips with the planet's axis; the group itself only carries place and size. */
  readonly body = new T.Group()
  private surface: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private halo?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private ring?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private look: Look
  near = false
  turn = 0
  constructor(readonly id: BodyId, tilt?: number) {
    ball ??= new T.SphereGeometry(1, 128, 80); flat ??= new T.PlaneGeometry(2, 2)
    const look = this.look = LOOKS[id], { wide, tall } = BODIES[id], air = new T.Color(look.air[0])
    this.surface = new T.Mesh<T.BufferGeometry, T.ShaderMaterial>(ball, new T.ShaderMaterial({
      vertexShader: VERTEX, defines: { ...(look.gas ? { GAS: 1 } : {}), ...(look.skin === 'earth' ? { EARTH: 1 } : {}), ...(id === 'saturn' ? { RINGED: 1 } : {}) },
      uniforms: { uMap: { value: null }, uReady: { value: 0 }, uTone: { value: new T.Color(look.tone) }, uSun: { value: new T.Vector3(1, 0, 0) }, uSunLocal: { value: new T.Vector3(1, 0, 0) }, uAir: { value: new T.Vector4(air.r, air.g, air.b, look.air[1]) }, uLight: { value: 1 }, uClouds: { value: null }, uCloudy: { value: 0 }, uRing: { value: null }, uRingAt: { value: new T.Vector3(RING[0] / wide, RING[1] / wide, 0) }, uAmbient: { value: 0 } },
      fragmentShader: /* glsl */`uniform sampler2D uMap, uClouds, uRing; uniform float uReady, uLight, uCloudy, uAmbient; uniform vec3 uTone, uSun, uSunLocal, uRingAt; uniform vec4 uAir;
varying vec2 vUv; varying vec3 vN, vLocal, vView; ${look.skin === 'map' || look.skin === 'earth' ? '' : NOISE}
void main() {
  vec3 n = normalize(vN), v = normalize(vView); float mu = clamp(dot(n, v), 0., 1.), mu0 = dot(n, uSun);
  ${SKINS[look.skin]}
  #ifdef GAS
    float day = pow(clamp((mu0 + .06) / 1.06, 0., 1.), 1.05) * pow(clamp(mu, .02, 1.), .22);
  #else
    float day = max(mu0, 0.) * mix(1., 1.7 / (1. + 1.7 * (max(mu0, 0.) / (max(mu0, 0.) + mu + .05))), .55);
  #endif
  day = mix(day, 1., uAmbient); float shade = 1.;
  #ifdef RINGED
    vec3 p = vLocal * vec3(1., ${(tall / wide).toFixed(5)}, 1.); float k = -p.y / (abs(uSunLocal.y) < 1e-4 ? 1e-4 : uSunLocal.y);
    if (k > 0.) { float u = (length((p + uSunLocal * k).xz) - uRingAt.x) / (uRingAt.y - uRingAt.x); if (u > 0. && u < 1.) shade = 1. - .9 * textureLod(uRing, vec2(u, .5), 2.5).a; }
  #endif
  #ifdef EARTH
    float cloud = smoothstep(.06, .85, texture2D(uClouds, vUv).r) * uCloudy, sea = smoothstep(.01, .06, albedo.b - max(albedo.r, albedo.g)) * uReady;
    vec3 h = normalize(uSun + v), colour = albedo * day * 2.1; float f = clamp(dot(n, h), 0., 1.);
    colour += vec3(1., .93, .82) * (pow(f, 90.) * .16 + pow(f, 14.) * .05) * sea * smoothstep(0., .2, mu0);
    colour = mix(colour, vec3(1.02, 1., .98) * day * 1.7, cloud * .93); colour += albedo * vec3(.03, .045, .075);
  #else
    vec3 colour = albedo * day * shade * ${look.skin === 'map' ? (look.gas ? '1.6' : '2.1') : '1.25'};
  #endif
  float rim = pow(clamp(1. - mu, 0., 1.), 3.2) * uAir.w * smoothstep(-.12, .35, mu0) * mix(1., shade, .7);
  colour = mix(colour, uAir.rgb * 1.15, clamp(rim * .75, 0., .8));
  gl_FragColor = vec4(colour * uLight, 1.);
}` }))
    this.surface.scale.y = tall / wide; this.body.add(this.surface)
    this.body.rotation.z = -(tilt ?? look.tilt) * Math.PI / 180; this.group.add(this.body)
    if (look.air[1]) {
      this.halo = new T.Mesh<T.BufferGeometry, T.ShaderMaterial>(flat, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: { uSun: { value: new T.Vector3(1, 0, 0) }, uColour: { value: air }, uPower: { value: look.air[1] }, uEdge: { value: 1 } },
        vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 1.16; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 1.16, 1.); }',
        fragmentShader: /* glsl */`uniform vec3 uSun, uColour; uniform float uPower, uEdge; varying vec2 vAt;
void main() { float r = length(vAt), h = max(r - uEdge, 0.) / .022; vec3 up = vec3(vAt / max(r, 1e-4), 0.); gl_FragColor = vec4(uColour * exp(-h * 1.5) * step(uEdge * .985, r) * smoothstep(-.35, .45, dot(up, uSun)) * uPower * .5 * (1. - smoothstep(1.1, 1.16, r)), 1.); }` }))
      this.halo.renderOrder = 2; this.group.add(this.halo)
    }
    if (id === 'saturn') {
      const g = new T.RingGeometry(RING[0] / wide, RING[1] / wide, 200, 1); g.rotateX(-Math.PI / 2)
      this.ring = new T.Mesh<T.BufferGeometry, T.ShaderMaterial>(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide,
        uniforms: { uRing: { value: null }, uReady: { value: 0 }, uSunLocal: { value: new T.Vector3(0, 1, 0) }, uLight: { value: 1 }, uAmbient: { value: 0 } },
        vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: /* glsl */`uniform sampler2D uRing; uniform vec3 uSunLocal; uniform float uReady, uLight, uAmbient; varying vec3 vAt;
void main() {
  float r = length(vAt.xz), u = (r - ${(RING[0] / wide).toFixed(5)}) / ${((RING[1] - RING[0]) / wide).toFixed(5)}; if (u < 0. || u > 1. || uReady < .01) discard;
  vec4 lit = texture2D(uRing, vec2(u, .5)); float along = dot(vAt, uSunLocal), dark = along < 0. ? smoothstep(.97, 1.01, length(vAt - uSunLocal * along)) : 1.;
  gl_FragColor = vec4(pow(clamp(lit.rgb, 0., 1.), vec3(1.18)) * 1.75 * mix(mix(.02, 1., dark), 1., uAmbient) * uLight, lit.a * uReady);
}` }))
      this.ring.renderOrder = 1; this.body.add(this.ring)
    }
  }
  /** `sun` points from the planet to the Sun. */
  update(camera: T.Camera, pictures: Pictures, sun: T.Vector3, dt: number, light = 1, ambient = 0) {
    const { look, surface, ring, halo } = this, u = surface.material.uniforms, ease = (k: string) => { u[k].value = Math.min(1, u[k].value + dt * 2.5) }
    const file = (name?: string) => name && (name[0] === '/' ? name : `${HOME}${name}.webp`)
    this.turn += dt * .012; surface.rotation.y = (look.face + this.turn) * 2 * Math.PI
    const want = file(this.near ? look.large : look.small), map = want ? pictures.get(want) ?? pictures.get(file(look.small)!) : null
    if (map) { u.uMap.value = map; ease('uReady') }
    if (look.skin === 'earth') { const c = pictures.get(this.near ? '/assets/earth-spin-orbit/clouds-nasa-2k.webp' : `${HOME}earth-clouds-1k.webp`) ?? pictures.get(`${HOME}earth-clouds-1k.webp`); if (c) { u.uClouds.value = c; ease('uCloudy') } }
    u.uLight.value = light; u.uAmbient.value = ambient
    u.uSun.value.copy(sun).transformDirection(camera.matrixWorldInverse)
    this.group.updateWorldMatrix(true, true)
    if (ring) {
      u.uSunLocal.value.copy(sun).transformDirection(inverse.copy(this.body.matrixWorld).invert()); ring.material.uniforms.uSunLocal.value.copy(u.uSunLocal.value); ring.material.uniforms.uLight.value = light; ring.material.uniforms.uAmbient.value = ambient
      const strip = pictures.get(`${HOME}ring-lit.webp`); if (strip) { u.uRing.value = strip; ring.material.uniforms.uRing.value = strip; ring.material.uniforms.uReady.value = Math.min(1, ring.material.uniforms.uReady.value + dt * 2) }
    }
    if (halo) {
      halo.quaternion.copy(camera.quaternion); halo.material.uniforms.uSun.value.copy(u.uSun.value)
      // The edge of a ball seen from nearby is wider than its middle section.
      const d = camera instanceof T.PerspectiveCamera ? spot.setFromMatrixPosition(this.group.matrixWorld).distanceTo(camera.position) / this.group.scale.x : 1e4
      halo.material.uniforms.uEdge.value = clamp(d / Math.sqrt(Math.max(d * d - 1, .05)), 1, 1.12); halo.material.uniforms.uPower.value = look.air[1] * light * (BODIES[this.id].wide / BODIES[this.id].tall > 1.03 ? 0 : 1)
    }
  }
  dispose() { this.surface.material.dispose(); this.halo?.material.dispose(); this.ring?.material.dispose(); this.ring?.geometry.dispose() }
}
const inverse = new T.Matrix4(), spot = new T.Vector3()
