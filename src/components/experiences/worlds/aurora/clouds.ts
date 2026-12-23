/** Broken cloud a few kilometres up, seen from above: planes fly just over it, the lights stand far higher. */
import * as T from 'three'
import { Fill } from './stage'
import { eyeGlsl, type EyeUniforms } from './view'

/** Kilometres above the sea. */
export const CLOUD_TOP = 3.2

export class Clouds {
  private fill: Fill
  private uniforms
  constructor(eye: EyeUniforms, grain: T.Texture, disc: T.Texture) {
    this.uniforms = { ...eye, uNoise: { value: grain }, uSkyDisc: { value: disc }, uEast: { value: new T.Vector3() }, uNorth: { value: new T.Vector3() }, uMuch: { value: 0 }, uFog: { value: 0 }, uTime: { value: 0 }, uBack: { value: 0 } }
    this.fill = new Fill(/* glsl */`precision highp float; precision highp sampler2D;
varying vec2 vUv; uniform sampler2D uNoise, uSkyDisc; uniform vec3 uEast, uNorth; uniform float uMuch, uFog, uTime, uBack;
${eyeGlsl}
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }
/** How thick the cloud is here; detail smaller than a pixel is left out. */
float puff(vec2 p, float px) {
  p += 1.6 * vec2(wave(p / 7. + 3.1), wave(p / 7. + 41.7)); float v = 0., a = .5, size = 17.;
  for (int i = 0; i < 6; i++) { v += a * mix(.5, wave(p / size + float(i) * 13.7), 1. - smoothstep(.35, 1.1, px / size)); p = mat2(.8, .6, -.6, .8) * p; a *= .52; size *= .43; }
  return v;
}
void main() {
  vec3 d = rayAt(vUv); float up = dot(d, uUp), r0 = EARTH + uHeight, b = up * r0, c = (uHeight - ${CLOUD_TOP.toFixed(1)}) * (r0 + EARTH + ${CLOUD_TOP.toFixed(1)}), q = b * b - c;
  vec3 sky = textureLod(uSkyDisc, vec2(.5), 5.).rgb, light = sky * .62 + vec3(.0040, .0075, .0145) * 1.5; vec4 mist = vec4(light * .55, uFog);
  if (b > 0. || q < 0. || c < 0.) { gl_FragColor = vec4(mist.rgb, mist.a * smoothstep(.9, -.2, up)); return; }
  float t = c / (sqrt(q) - b); vec2 way = vec2(dot(d, uEast), dot(d, uNorth)), p = way * t - vec2(0., uBack) + vec2(uTime * .01, 0.);
  float px = max(length(dFdx(p)), length(dFdy(p))) * .6, dip = max(.06, -up);
  // One step along the ray toward the eye, so that thick parts stand up in front of thin ones.
  float first = puff(p, px); p -= way / dip * max(0., first - .46) * 2.6;
  float v = puff(p, px), side = puff(p + vec2(.55, .8), px), body = smoothstep(.455, .60, v), relief = clamp(.62 + (v - side) * 4.2, .12, 1.5);
  float deep = smoothstep(.46, .74, v), haze = 1. - exp(-t / 210.);
  vec3 col = light * (.36 + 1.25 * relief * (.45 + .8 * deep)); col = mix(col, light * .42, haze * .75);
  gl_FragColor = vec4(mix(col, mist.rgb, uFog), max(body * uMuch * (1. - .5 * haze), uFog));
}`, this.uniforms, { transparent: true })
  }
  draw(gl: T.WebGLRenderer, height: number, back: number, seconds: number, east: T.Vector3, north: T.Vector3) {
    const u = this.uniforms, ramp = (a: number, b: number) => T.MathUtils.smoothstep(height, a, b); u.uMuch.value = ramp(CLOUD_TOP + 0.1, CLOUD_TOP + 1.6) * (1 - ramp(28, 56)); u.uFog.value = 0.62 * Math.exp(-(((height - CLOUD_TOP) / 0.5) ** 2))
    if (u.uMuch.value < 0.005 && u.uFog.value < 0.005) return
    u.uTime.value = seconds; u.uBack.value = back; u.uEast.value.copy(east); u.uNorth.value.copy(north); this.fill.draw(gl)
  }
  dispose() { this.fill.dispose() }
}
