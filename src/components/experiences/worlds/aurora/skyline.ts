/** A plain horizon for places other than the fjord: drawn ridges, not a survey. */
import * as T from 'three'
import { Fill } from './stage'
import { eyeGlsl, type EyeUniforms } from './view'

export type Look = { /** Ridge heights in degrees, far to near. */ ridges: readonly [number, number, number]; trees: number; wall: number; snow: number; seed: number }

export class Skyline {
  private fill: Fill
  private uniforms
  constructor(eye: EyeUniforms, grain: T.Texture, disc: T.Texture) {
    this.uniforms = { ...eye, uNoise: { value: grain }, uSkyDisc: { value: disc }, uEast: { value: new T.Vector3() }, uNorth: { value: new T.Vector3() }, uRidges: { value: new T.Vector3() }, uTrees: { value: 0 }, uWall: { value: 0 }, uSnow: { value: 0 }, uSeed: { value: 0 }, uCity: { value: 0 } }
    this.fill = new Fill(/* glsl */`precision highp float; precision highp sampler2D;
varying vec2 vUv; uniform sampler2D uNoise, uSkyDisc; uniform vec3 uEast, uNorth, uRidges; uniform float uTrees, uWall, uSnow, uSeed, uCity;
${eyeGlsl}
float wave(float x, float y) { vec2 p = vec2(x, y), i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }
float ridge(float a, float k) { return .62 * wave(a / 14. + k * 7.3 + uSeed, k + .5) + .25 * wave(a / 4.6 + k * 3.1 + uSeed, k + 9.5) + .1 * wave(a / 1.5 + uSeed, k + 17.5) + .04 * wave(a / .42, k + 23.5); }
/** The ridge the wall stands on. */
float crest(float a, float h) { return h * (.1 + 1.25 * (.6 * wave(a / 11. + 7.3 + uSeed, 1.5) + .28 * wave(a / 4.2 + 3.1 + uSeed, 10.5) + .05)) - .2; }
float cover(float top, float up, float soft) { return clamp((top - up) / soft + .5, 0., 1.); }
/** A pointed tree on every step of the row; returns how high it reaches here. */
float trees(float a, float step_, float tall, float row) {
  float best = 0.;
  for (int i = -1; i <= 1; i++) { float n = floor(a / step_) + float(i), r = wave(n * 3.7, row), at = (n + .5 + (r - .5) * .7) * step_, high = tall * (.45 + .75 * wave(n * 1.9 + 40.3, row)), x = abs(a - at) / (high * .19); best = max(best, high * (1. - x) + .10 * high * (fract((1. - x) * 5.) - .5) * step(x, 1.)); }
  return best;
}
void main() {
  vec3 d = rayAt(vUv); float lift = dot(d, uUp), up = degrees(asin(clamp(lift, -1., 1.))), a = degrees(atan(dot(d, uEast), dot(d, uNorth))), soft = max(fwidth(up), .004) * 1.2;
  vec3 light = textureLod(uSkyDisc, vec2(.5, .72), 5.).rgb, base = vec3(.0040, .0075, .0145); vec4 c = vec4(0.);
  for (int i = 0; i < 3; i++) {
    float k = float(i), h = i == 0 ? uRidges.x : i == 1 ? uRidges.y : uRidges.z, top = h * (.2 + 1.35 * ridge(a, k)) - .4;
    float stone = 0.;
    if (i == 1 && uWall > 0.) {
      // The wall climbs along the middle ridge, with a watchtower every so often.
      float line = crest(a, h), high = line + .5 + step(.42, fract(a * 2.6)) * .1, n = floor(a / 9. + .5);
      top = line; stone = step(up, high) * step(line - .1, up); top = max(top, high);
      for (int j = -1; j <= 1; j++) {
        float m = n + float(j), at = m * 9. + (wave(m * 5.3, 31.5) - .5) * 4., x = (a - at) / .78, foot = crest(at, h) - .25, roof = foot + 1.75 + step(.4, fract((x + 1.) * 2.5)) * .16;
        if (abs(x) < 1. + .08 * step(foot + 1.6, up)) { top = max(top, roof); float hole = step(abs(fract((x + 1.) * 1.5) - .5), .17) * step(foot + .92, up) * step(up, foot + 1.28); stone = up > foot ? 1. - .72 * hole : stone; }
      }
    }
    if (uTrees > 0. && (i == 2 || (i == 1 && uWall == 0.))) top += trees(a + k * 31., i == 1 ? .34 : .95, (i == 1 ? .55 : 2.1) * uTrees, k * 5. + 50.5);
    float mist = i == 0 ? .75 : i == 1 ? .32 : 0.; vec3 skin = mix(vec3(.05), vec3(.5, .56, .64), uSnow * (i == 2 ? .8 : .5));
    skin = mix(skin, vec3(.62, .54, .46), stone); vec3 col = skin * (light * .5 + base * (1.6 + 2.6 * uWall)) * (1. - mist) + base * mist * 1.1 + vec3(.05, .024, .008) * uCity * mist;
    float on = cover(top, up, soft); c = mix(c, vec4(col, 1.), on);
  }
  // Level ground at your feet.
  float floor_ = cover(-.6, up, soft), grain = wave(a * 1.4 / max(.2, -lift), 3. / max(.02, -lift)); vec3 ground = mix(vec3(.028, .03, .03), vec3(.62, .68, .76), uSnow) * (light * .55 + base * 1.3) * (.78 + .34 * grain);
  c = mix(c, vec4(ground, 1.), floor_); gl_FragColor = c;
}`, this.uniforms, { transparent: true })
  }
  draw(gl: T.WebGLRenderer, look: Look, east: T.Vector3, north: T.Vector3, city: number) {
    const u = this.uniforms; u.uEast.value.copy(east); u.uNorth.value.copy(north); u.uRidges.value.set(...look.ridges); u.uTrees.value = look.trees; u.uWall.value = look.wall; u.uSnow.value = look.snow; u.uSeed.value = look.seed; u.uCity.value = city
    this.fill.draw(gl)
  }
  dispose() { this.fill.dispose() }
}
