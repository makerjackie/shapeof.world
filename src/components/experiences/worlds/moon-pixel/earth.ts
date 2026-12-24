/** The Earth from above, drawn by following each line of sight to the ball, so that its edge stays clean at any height. Units of 1,000 km. */
import * as T from 'three'
import type { Pictures } from './stage'
import { EARTH_KM, type Place } from './cities'
import { shrunk } from './model'

export const R = EARTH_KM / 1000
export const HOME_PLACE: Place = { lat: 40.77107, lon: -73.97464 }
const RAD = Math.PI / 180
export const pointOn = (p: Place, r = R, out = new T.Vector3()) => out.set(Math.cos(p.lat * RAD) * Math.cos(p.lon * RAD), Math.sin(p.lat * RAD), -Math.cos(p.lat * RAD) * Math.sin(p.lon * RAD)).multiplyScalar(r)
export const placeAt = (v: T.Vector3): Place => ({ lat: Math.asin(v.y / v.length()) / RAD, lon: Math.atan2(-v.z, v.x) / RAD })

export class EarthView {
  readonly scene = new T.Scene()
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  constructor(private pictures: Pictures, private files: { region: string; e: string }) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uBase: { value: null }, uClouds: { value: null }, uRegion: { value: null }, uNear: { value: null }, uHave: { value: new T.Vector4() }, uEye: { value: new T.Vector3() }, uBack: { value: new T.Matrix4() }, uCity: { value: new T.Vector3(1, 0, 0) }, uRing: { value: 1 }, uAngle: { value: 1 }, uSun: { value: new T.Vector3(1, 0, 0) }, uShow: { value: 1 }, uCloudy: { value: 0 }, uClose: { value: 1 }, uLine: { value: 0 }, uStar: { value: new T.Vector3(0, 1, 0) } },
      vertexShader: 'uniform mat4 uBack; varying vec3 vRay; void main() { vec4 a = uBack * vec4(position.xy, 1., 1.), b = uBack * vec4(position.xy, -1., 1.); vRay = a.xyz / a.w - b.xyz / b.w; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`uniform sampler2D uBase, uClouds, uRegion, uNear; uniform vec4 uHave; uniform vec3 uEye, uCity, uSun; uniform vec3 uStar; uniform float uClose, uLine, uRing, uAngle, uShow, uCloudy; varying vec3 vRay;
const float R = ${R.toFixed(4)};
void main() {
  vec3 d = normalize(vRay); float b = dot(uEye, d), c = dot(uEye, uEye) - R * R, h = b * b - c;
  vec3 close = uEye - d * b; float miss = length(close) - R; vec3 colour = vec3(0.); float solid = 0.;
  float t = -b - sqrt(max(h, 0.)); vec3 at = uEye + d * t, n = at / R;
  if (h > 0. && t > 0.) {
    float lat = asin(clamp(n.y, -1., 1.)), lon = atan(-n.z, n.x); vec2 uv = vec2(lon / 6.2831853 + .5, .5 - lat / 3.14159265);
    // Without this the seam at the date line picks the coarsest picture.
    vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
    vec2 deg = vec2(lon, lat) * 57.2957795 - vec2(${HOME_PLACE.lon}, ${HOME_PLACE.lat}), r = vec2(deg.x / 12. + .5, .5 - deg.y / 12.); vec2 q = abs(r - .5);
    // Close by, the picture of the whole Earth is too coarse and too bright for its neighbour: soften and dim it there.
    float soft = 2.4 / 4096. * (1. - uCloudy); vec3 base = textureGrad(uBase, uv, dx + vec2(soft, 0.), dy + vec2(0., soft)).rgb * mix(.55, 1., max(uCloudy, smoothstep(.6, 1.6, max(q.x, q.y)))); colour = mix(vec3(.02, .07, .14), base, uHave.x);
    colour = mix(colour, textureGrad(uRegion, clamp(r, 0., 1.), dx * vec2(30., 15.), dy * vec2(30., 15.)).rgb, uHave.y * (1. - smoothstep(.36, .49, max(q.x, q.y))));
    vec2 m = vec2(deg.x * ${(111320 * Math.cos(HOME_PLACE.lat * RAD)).toFixed(1)}, -deg.y * ${(110574 + 1118 * Math.sin(HOME_PLACE.lat * RAD) ** 2).toFixed(1)}) / 150000. + .5; q = abs(m - .5);
    colour = mix(colour, textureGrad(uNear, clamp(m, 0., 1.), dx * vec2(202., 133.), dy * vec2(202., 133.)).rgb, uHave.z * uClose * (1. - smoothstep(.36, .49, max(q.x, q.y))));
    float veil = smoothstep(.06, .85, textureGrad(uClouds, uv, dx, dy).r) * uHave.w * uCloudy, sun = dot(n, uSun), day = .16 + .95 * smoothstep(-.15, .75, sun);
    colour = mix(colour * mix(1., 1.45, uCloudy), vec3(.62, .66, .70), veil * .55) * mix(1., day, uCloudy);
    float rim = pow(clamp(1. - max(dot(n, -d), 0.), 0., 1.), 3.); colour = mix(colour, vec3(.24, .46, .85) * day, rim * .6 * uCloudy);
    // Everywhere the next star could lie.
    float a = acos(clamp(dot(n, uCity), -1., 1.)), w = max(fwidth(a), 1e-5), e = abs(a - uAngle);
    colour += vec3(1., .25, .13) * ((1. - smoothstep(w * .7, w * 1.8, e)) * 1.2 + .35 * exp(-e / (w * 7.))) * uRing;
    // The way from the ball to the next star.
    vec3 pole = normalize(cross(uCity, uStar)); float off = abs(asin(clamp(dot(n, pole), -1., 1.))), lw = max(fwidth(off), 1e-5), along = atan(dot(n, cross(pole, uCity)), dot(n, uCity));
    colour += vec3(1., .80, .48) * ((1. - smoothstep(lw * .6, lw * 1.7, off)) * 1.1 + .22 * exp(-off / (lw * 6.))) * step(0., along) * step(along, uAngle * uLine) * uRing;
    solid = 1.;
  } else { float g = exp(-max(miss, 0.) / .09) * step(b, 0.); colour = vec3(.20, .42, .85) * g * .55 * uCloudy * smoothstep(-.5, .6, dot(normalize(close), uSun)); solid = 0.; }
  gl_FragColor = vec4(colour * uShow, solid * uShow);
}`, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }))
    this.mesh.frustumCulled = false; this.scene.add(this.mesh)
  }
  update(camera: T.PerspectiveCamera, city: Place, star: Place, line: number, show: number, ring: number, height: number) {
    const u = this.mesh.material.uniforms, p = this.pictures, have = u.uHave.value as T.Vector4
    const set = (name: string, url: string, k: 'x' | 'y' | 'z' | 'w', clampS: boolean) => { const t = p.get(url); if (t) { if (clampS) t.wrapS = T.ClampToEdgeWrapping; u[name].value = t; have[k] = Math.min(1, have[k] + .05) } }
    set('uBase', '/assets/solar-system/earth-bmng-4k.webp', 'x', false); set('uClouds', '/assets/earth-spin-orbit/clouds-nasa-2k.webp', 'w', false); set('uRegion', this.files.region, 'y', true); set('uNear', this.files.e, 'z', true)
    u.uEye.value.copy(camera.position); u.uBack.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); pointOn(city, 1, u.uCity.value); pointOn(star, 1, u.uStar.value); u.uLine.value = line; u.uClose.value = 1 - Math.min(1, Math.max(0, (height - .32) / .6))
    u.uAngle.value = shrunk(4.2465 * 9.4607304725808e12) / 1000 / EARTH_KM; u.uShow.value = show; u.uRing.value = ring; u.uCloudy.value = Math.min(1, Math.max(0, (height - .8) / 3))
    u.uSun.value.set(-.35, .45, .8).transformDirection(camera.matrixWorld)
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
