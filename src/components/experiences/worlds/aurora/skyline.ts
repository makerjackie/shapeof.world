/** A plain horizon for places other than the fjord: drawn ridges, not a survey. Near Beijing the Great Wall runs over them, with a watchtower close by. */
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
// The wall passes a watchtower close by and runs away over the ridge on both sides. y: degrees from that tower.
const float WIDE = 9., TALL = 2.15, EVERY = 6.6;
/** 1 beside the near tower, small far away; heights shrink with it. */
float near(float y) { return 1. / (1. + y * y / (WIDE * WIDE)); }
/** The way along the wall, counted in its own height, and back. */
float along(float y) { return (y + y * y * y / (3. * WIDE * WIDE)) / TALL; }
float placed(float u) { return 2. * WIDE * sinh(asinh(1.5 * TALL * u / WIDE) / 3.); }
/** Where the wall stands, in degrees above the horizon. */
float foot(float y) { float p = near(y), far = 1. - p; return 2.2 - 3.5 * p + .11 * y * p + far * (1.9 * wave(y / 7. + uSeed, 1.5) - .95 + .5 * wave(y / 2.3 + uSeed, 10.5) - .25); }
float bar(float x, float half_, float px) { return clamp((half_ - abs(x)) / px + .5, 0., 1.); }
float cover(float top, float up, float soft) { return clamp((top - up) / soft + .5, 0., 1.); }
/** Lays a colour over the picture so far; where nothing has been drawn yet the sky shows through. */
void over(inout vec4 c, vec3 col, float on) { float a = on + c.a * (1. - on); c = vec4((col * on + c.rgb * c.a * (1. - on)) / max(a, 1e-4), a); }
/** Hill, wall and towers. */
void greatWall(inout vec4 c, float a, float up, float px, vec3 light, vec3 base) {
  float y = a - 3., p = near(y), ground = foot(y);
  // The city behind the visitor lights the faces a little; far stretches sink into the air.
  vec3 town = vec3(.092, .066, .043), air = base * .9 + vec3(.05, .024, .008) * uCity * .5;
  float rock = wave(a / 1.7, up * 1.1 + 3.) * .5 + wave(a / .55, up * 2.6 + 9.) * .32 + wave(a / .19, up * 7. + 21.) * .18, deep = clamp((ground - up) / 5., 0., 1.);
  vec3 hill = mix(vec3(.10, .092, .075), vec3(.19, .165, .125), smoothstep(.35, .75, rock)) * (town * mix(.62, .30, deep) + light * .5 + base * .9);
  over(c, mix(air, hill, .35 + .65 * smoothstep(.03, .4, p)), cover(ground, up, px));
  // The wall itself: a face of brick, a line of stone under the parapet, and gaps along the top.
  float h = TALL * p, e = px / h, u = along(y), v = (up - ground) / h, fine = clamp(1.4 - e * 9., 0., 1.);
  float gap = bar(abs(fract(u * 1.9) - .5), .27, max(fwidth(u * 1.9), .02)), top = 1. + .19 * gap * clamp(1.6 - e * 3., 0., 1.);
  float brick = 1. - .28 * fine * smoothstep(.78, .96, abs(fract(v * 9.) - .5) * 2.); brick *= .84 + .32 * wave(u * 7., v * 11.);
  vec3 face = vec3(.60, .50, .39) * brick * (town * (.42 + .62 * clamp(v, 0., 1.)) + light * .7 + base);
  face *= 1. - .35 * bar(v - .84, .022, e) * fine; face += vec3(.60, .50, .39) * light * .5 * smoothstep(.9, 1.1, v);
  over(c, mix(air, face, .30 + .70 * smoothstep(.03, .45, p)), bar(v - top * .5 + .03, top * .5 + .03, e));
  // Watchtowers, one after another, with arched windows.
  float n = floor(u / EVERY + .5);
  for (int j = 1; j >= -1; j--) {
    float k = n + float(j), at = placed(k * EVERY), q = near(at), s = TALL * q, g = foot(at), X = (y - at) / s, Y = (up - g) / s, f = px / s; if (abs(X) > 2.6 || Y > 4.) continue;
    float half_ = .98 - .035 * Y, teeth = bar(abs(fract((X / half_ * .5 + .5) * 5.) - .5), .31, max(f * 2.6, .02)), roof = 2.08 + .2 * teeth;
    float body = bar(Y - roof * .5 + .1, roof * .5 + .1, f) * bar(X, half_ + .05 * bar(Y - 1.84, .05, f), f); if (body <= 0.) continue;
    float win = 0.; for (int w = -1; w <= 1; w++) { float x = X - float(w) * .54; win = max(win, max(bar(x, .125, f) * bar(Y - 1.2, .2, f), clamp((.125 - length(vec2(x, Y - 1.4))) / f + .5, 0., 1.))); }
    float rows = 1. - .24 * clamp(1.4 - f * 9., 0., 1.) * smoothstep(.78, .96, abs(fract(Y * 9.) - .5) * 2.); rows *= .84 + .32 * wave(X * 7. + k * 9.1, Y * 11.);
    vec3 stone = vec3(.66, .55, .43) * rows * (town * (.5 + .42 * clamp(Y * .5, 0., 1.)) * (1.08 - .22 * X) + light * .7 + base); stone *= 1. + .25 * bar(Y - 1.84, .05, f);
    // Somebody is spending the night in the two nearest towers.
    float lamp = abs(k) < .5 ? 1. : k == -1. ? .7 : 0., round_ = exp(-3.2 * length(vec2(abs(abs(X) - .27) - .27, (Y - 1.28) * .9)));
    stone += vec3(.66, .5, .34) * vec3(.30, .135, .042) * lamp * round_; stone = mix(stone, mix(vec3(.004, .005, .008), vec3(2.9, 1.42, .44) * (1.15 - .5 * abs(Y - 1.2) * 2.), lamp), win);
    over(c, mix(air, stone, .32 + .68 * smoothstep(.03, .45, q)), body);
  }
  // Bushes at the visitor's feet.
  float bush = -3.9 + 1.5 * wave(a / 5.2 + 2.7, 4.5) + .5 * wave(a / 1.3, 13.5) + .22 * wave(a / .36, 25.5) + .1 * wave(a / .13, 33.5);
  over(c, base * .30 + light * .05 + vec3(.0012, .001, .0008) * wave(a / .3, up * 3.), cover(bush, up, max(px, .05)));
}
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
    if (uWall > 0. && i > 0) break;
    float k = float(i), h = i == 0 ? uRidges.x : i == 1 ? uRidges.y : uRidges.z, top = h * (.2 + 1.35 * ridge(a, k)) - .4;
    if (uTrees > 0. && i > 0) top += trees(a + k * 31., i == 1 ? .34 : .95, (i == 1 ? .55 : 2.1) * uTrees, k * 5. + 50.5);
    float mist = i == 0 ? .75 : i == 1 ? .32 : 0.; vec3 skin = mix(vec3(.05), vec3(.5, .56, .64), uSnow * (i == 2 ? .8 : .5));
    vec3 col = skin * (light * .5 + base * 1.6) * (1. - mist) + base * mist * 1.1 + vec3(.05, .024, .008) * uCity * mist;
    float on = cover(top, up, soft); c = mix(c, vec4(col, 1.), on);
  }
  if (uWall > 0.) { c.rgb /= max(c.a, 1e-4); greatWall(c, a, up, soft, light, base); gl_FragColor = c; return; }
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
