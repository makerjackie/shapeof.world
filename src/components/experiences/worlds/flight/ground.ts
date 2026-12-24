/** A runway in the same early morning. The plane stands still at the origin and the ground runs by towards +z. Metres. */
import * as T from 'three'
import { GROUND } from './plane'
import { SUN, skyGlsl } from './sky'
import { Fill } from './stage'

export class Ground {
  private view: Fill
  private lamps: T.Points
  private scene = new T.Scene()
  constructor() {
    this.view = new Fill(/* glsl */`uniform vec3 uEye, uSun; uniform mat4 uUnproject; uniform float uGone, uDown, uTime, uRush, uTilt; out vec4 o; ${skyGlsl}
float fbm(vec2 p) { return skyNoise(p) * .55 + skyNoise(p * 2.13 + 5.) * .28 + skyNoise(p * 4.31 + 9.) * .17; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, w = p - a; return length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.)); }
/** 1 inside a band, softened by the size of a pixel. */
float band(float d, float half_, float w) { return clamp((half_ - abs(d)) / w + .5, 0., 1.) * min(1., 2. * half_ / w); }
void main() {
  vec4 q = uUnproject * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz / q.w - uEye), low = normalize(vec3(d.x, .012, d.z)), haze = skyClear(low, uSun); float around = atan(d.x, -d.z);
  vec3 c = skyFull(vec3(d.x, max(d.y, 0.), d.z), uSun, uTime);
  // Hills far off, one behind the other in the haze.
  for (float k = 0.; k < 3.; k++) { float x = around * (5. + k * 3.) + k * 11., y = (.040 - .011 * k) * (.35 + fbm(vec2(x, k * 7.))) - uEye.y * .0; vec3 hill = mix(vec3(.27, .27, .36), haze, .74 - .17 * k); c = mix(c, hill, smoothstep(.0011, -.0011, d.y - y)); }
  { float x = around * 60., y = .0062 * (.35 + fbm(vec2(x * 1.7, 2.)) * 1.4); c = mix(c, mix(vec3(.15, .17, .16), haze, .42), smoothstep(.0009, -.0009, d.y - y)); }
  float top = uEye.y - uDown;
  if (d.y < 0. && top > 0.) {
    float t = top / -d.y; vec3 p = uEye + d * t; vec2 g = vec2(p.x, p.z - uGone); float far = length(p - uEye), wide = far * .0011 + .004, wx = max(fwidth(p.x), 1e-3) + .02, wz = min(fwidth(p.z), 90.) + .02 + uRush, x = abs(p.x);
    float coarse = fbm(g * .012), fine = mix(skyNoise(g * vec2(1.6, 1.6 / (1. + uRush * 5.))), .5, clamp(far / 260., 0., 1.));
    // Meadow with dew, darker and lighter patches, mown strips along the runway.
    float mown = smoothstep(.45, .55, abs(fract(p.x / 26.) - .5) * 2.); vec3 grass = mix(vec3(.115, .135, .062), vec3(.31, .26, .115), coarse * .75 + fine * .3) * (.9 + .16 * mown);
    grass += vec3(1., .66, .36) * .16 * pow(max(dot(normalize(d.xz), normalize(uSun.xz)), 0.), 3.);
    float slab = band(mod(p.x + 3.75, 7.5) - 3.75, .03, wx) * .5 + band(mod(g.y, 7.5) - 3.75, .03, wz) * .5, rubber = exp(-pow((x - 4.9) / 1.5, 2.)) * .30 * (.55 + .6 * fbm(vec2(p.x * 2.2, g.y * .01)));
    vec3 stone = vec3(.235, .225, .232) * (.86 + .22 * coarse + .14 * fine) * (1. - slab * .28) * (1. - rubber); stone = mix(stone * 1.06, stone * .80, smoothstep(22.3, 22.9, x));
    float mark = band(mod(g.y, 50.) - 25., 15., wz) * band(p.x, .45, wx) + band(x - 21.6, .45, wx); stone = mix(stone, vec3(.86, .83, .78), clamp(mark, 0., 1.) * .88);
    // At a low angle the concrete shines with the sky.
    vec3 bounce = skyClear(normalize(vec3(d.x, -d.y + .03, d.z)), uSun); stone = mix(stone * 1.25, bounce, .05 + .62 * pow(1. - min(-d.y, 1.), 9.));
    c = mix(grass * 1.25, stone, smoothstep(30. + wx, 30. - wx, x));
    // Shadow of the plane, and the dark right under it.
    float h = -uDown; vec3 s = p + uSun * (h / uSun.y); float sx = abs(s.x), shade = min(seg(s.xz, vec2(0., -27.), vec2(0., 30.)) - 3., seg(vec2(sx, s.z), vec2(2., -2.), vec2(31., 13.)) - mix(5.4, 1.2, clamp(sx / 31., 0., 1.)));
    shade = min(shade, seg(vec2(sx, s.z), vec2(10.3, -9.8), vec2(10.3, -5.)) - 1.9); float soft = .6 + h * .05; c *= 1. - .52 * smoothstep(soft, -soft, shade) * smoothstep(400., 60., far);
    float below = min(seg(p.xz, vec2(0., -25.), vec2(0., 24.)) - 2., seg(vec2(x, p.z), vec2(2., -2.), vec2(28., 11.)) - 2.5); c *= 1. - .46 * smoothstep(7., -3., below) * exp(-max(h - 5.35, 0.) * .12);
    for (float k = 0.; k < 3.; k++) { vec2 at = k < 2. ? vec2(k < 1. ? 4.9 : -4.9, 3.3) : vec2(0., -24.2); float r = length((p.xz - at) * (k < 2. ? vec2(1., .5) : vec2(1.2, 1.))); c *= 1. - .62 * smoothstep(1.7, .3, r) * exp(-max(h - 5.35, 0.) * 2.); }
    // Thin mist lies on the meadow.
    float mist = (1. - exp(-far * mix(.0011, .0019, smoothstep(30., 160., x)))) ; c = mix(c, haze * 1.0, clamp(mist * (.85 + .3 * fbm(g * .004 + 3.)), 0., 1.));
  }
  o = vec4(c, 1.); }`, { uEye: { value: new T.Vector3() }, uSun: { value: SUN }, uUnproject: { value: new T.Matrix4() }, uGone: { value: 0 }, uDown: { value: GROUND }, uTime: { value: 0 }, uRush: { value: 0 }, uTilt: { value: 0 } })
    // Lamps along both edges.
    const at: number[] = []; for (let k = -34; k < 34; k++) at.push(-24.5, 0, k * 60, 24.5, 0, k * 60)
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
    this.lamps = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uGone: { value: 0 }, uDown: { value: 0 }, uSize: { value: 900 } }, vertexShader: 'uniform float uGone, uDown, uSize; varying float vFar; void main() { vec3 p = position; p.z += mod(uGone, 60.); p.y = uDown + .4; vec4 q = modelViewMatrix * vec4(p, 1.); vFar = exp(q.z / 900.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(uSize * 1.3 / -q.z, 3., 46.); }', fragmentShader: 'varying float vFar; void main() { float a = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(vec3(1.9, 1.35, .75) * (pow(a, 5.) * 3. + a * a * .10) * vFar, 1.); }' })); this.lamps.frustumCulled = false; this.scene.add(this.lamps)
  }
  warm(gl: T.WebGLRenderer) { return this.view.warm(gl) }
  /** `height`: how far the wheels are above the ground; `speed` in metres per second. */
  draw(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, camera: T.PerspectiveCamera, { time, gone, height, speed }: { time: number; gone: number; height: number; speed: number }) {
    const u = this.view.u; u.uEye.value.copy(camera.position); u.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.uGone.value = gone; u.uDown.value = GROUND - height; u.uTime.value = time; u.uRush.value = speed / 90; this.view.draw(gl, target)
  }
  /** Drawn after the plane, so that it hides the lamps behind it. */
  glow(gl: T.WebGLRenderer, camera: T.Camera, gone: number, height: number, pixels: number) { const u = (this.lamps.material as T.ShaderMaterial).uniforms; u.uGone.value = gone; u.uDown.value = GROUND - height; u.uSize.value = pixels; gl.render(this.scene, camera) }
  dispose() { this.view.dispose(); this.lamps.geometry.dispose(); (this.lamps.material as T.Material).dispose() }
}
