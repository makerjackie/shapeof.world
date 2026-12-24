/** What lies around the house: earth cut open in front, a hillside, a town in the valley, a television tower and a phone mast. Drawn, not measured. */
import * as T from 'three'
import { screen } from './load'
import { TOOLS } from './ink'

export const LAND_VERTEX = 'in vec3 position; out vec2 vAt; void main() { vAt = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
const LAND = TOOLS + `
in vec2 vAt; out vec4 o; uniform mat4 uBackTo; uniform vec3 uEye; uniform float uTime, uTurn, uPower; uniform vec4 uTower, uMast; uniform vec3 uInk0, uInk1; uniform vec2 uShow;
const float LEVEL = -.125, GROUND = -.10;
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
/** A lattice tower, in angles: x sideways, y up from its foot. Returns cover and how near its top is. */
float tower(vec2 p, float h, float px) {
  float y = p.y / h; if (y < -.02 || y > 1.02) return 0.; float w = h * (y < .66 ? mix(.085, .016, pow(clamp(y / .66, 0., 1.), .62)) : mix(.010, .0025, (y - .66) / .34)), x = abs(p.x), a = smoothstep(w + px, w - px, x) * smoothstep(w - h * .012 - px, w - h * .012 + px, x);
  if (y < .60) { float c = pow(1. - y, 1.4) * 13., f = abs(fract(c) - .5) * 2.; float dia = abs(x / w - f) * w; a = max(a, smoothstep(h * .005 + px, h * .003 - px * .3, dia) * step(x, w)); a = max(a, step(x, w) * smoothstep(.10, .02, abs(fract(c + .5) - .5)) * .8); } else a = max(a, smoothstep(w + px, w - px, x));
  float pod = smoothstep(1. + px / (h * .03), 1., length(vec2(p.x / (h * .056), (p.y - h * .655) / (h * .026)))), deck = smoothstep(px, -px, max(x - h * .032, abs(p.y - h * .70) - h * .010)); return max(a, max(pod, deck));
}
/** Lamps in the valley: position in the cell, brightness, and one number to tell them apart. */
vec3 town(float az, float u, float grid) { if (u > -.0015) return vec3(0.); vec2 s = vec2(grid, grid * 2.6), q = vec2(az, u) * s, i = floor(q), f = fract(q); float id = hash(i + 11.), crowd = smoothstep(.38, .72, noise(vec2(az * 14. + 3., u * 30.))) * smoothstep(-.075, -.012, u); vec2 c = .25 + .5 * vec2(hash(i + 3.), hash(i + 5.)); return vec3(length((f - c) / s), step(1. - crowd * .62, id), hash(i + 17.)); }
void main() {
  vec4 far = uBackTo * vec4(vAt * 2. - 1., 1., 1.); vec3 p = far.xyz / far.w, d = normalize(vec3(p.x, -p.z, p.y) - uEye); float az = atan(d.x, d.y), el = asin(d.z), u = el - LEVEL, px = fwidth(el) * .8;
  float h1 = .020 + .034 * cloud(vec2(az * 5. + 1.7, 2.)) + .012 * cos((az - uTower.x) * 9.), h2 = -.004 + .022 * cloud(vec2(az * 9. + 4., 7.)), up = clamp(u / .30, 0., 1.); vec2 t = vec2(az - uTower.x, u - uTower.y), m = vec2(az - uMast.x, u - uMast.y);
  float hill1 = smoothstep(h1 + px, h1 - px, u), hill2 = smoothstep(h2 + px, h2 - px, u), tw = tower(t, uTower.z, px) * (1. - .0), top = length(t - vec2(0., uTower.z * .86)), ms = 0.;
  { float hh = uMast.z, w = hh * .012; ms = smoothstep(w + px, w - px, abs(m.x)) * step(-.02, m.y) * step(m.y, hh); for (int i = -1; i <= 1; i++) ms = max(ms, smoothstep(px, -px, max(abs(m.x - float(i) * hh * .075) - hh * .016, abs(m.y - hh * .90) - hh * .085))); ms = max(ms, smoothstep(px, -px, max(abs(m.x) - hh * .09, abs(m.y - hh * .90) - hh * .006))); }
  vec3 lamp = town(az, u, 74.), lamp2 = town(az + .31, u, 41.); float dot1 = lamp.y * exp(-lamp.x * lamp.x / (px * px * 1.3 + 2e-7)), halo = lamp2.y * exp(-lamp2.x * 1100.);
  float slope = d.z + .125 * d.y, none = 0.; vec3 g = uEye + d * ((GROUND - .125 * uEye.y - uEye.z) / slope); bool lawn = slope < 0. && g.y > 0. && g.y < 90.; float near = lawn ? exp(-g.y * .055) : 0.; vec3 cutAt = uEye - d * (uEye.y / d.y); bool earth = cutAt.z < GROUND;
  float blades = lawn ? .55 + .5 * cloud(g.xy * vec2(3., 1.2)) + .35 * (noise(g.xy * vec2(26., 5.)) - .5) : 0.; float stars = pow(hash(floor(vec2(az, el) * 520.)), 420.) * step(h1, u); vec2 sp = fract(vec2(az, el) * 520.) - .5; stars *= exp(-dot(sp, sp) * 14.) * 3.; vec3 c;
  float leaf = 0.; { vec2 q = vec2(az - uMast.w, u + .045); for (int i = 0; i < 6; i++) { vec2 b = vec2(cos(float(i) * 1.9) * .020, .038 + sin(float(i) * 2.4) * .017); leaf = max(leaf, smoothstep(.0215, .016, length(q - b) + .010 * (cloud(q * 170.) - .5) * 1.6)); } leaf = max(leaf, smoothstep(.0026, .0016, abs(q.x + .0012 * sin(q.y * 160.))) * step(q.y, .03) * step(-.05, q.y)); }
  vec2 rock = cutAt.xz; float depth = GROUND - cutAt.z, stones = smoothstep(.70, .76, noise(rock * vec2(3.1, 4.6) + 5.) * .7 + .3 * noise(rock * 9.)), layer = cloud(vec2(rock.x * .35, rock.y * 2.4)), crumbs = noise(rock * 34.), under = exp(-depth * .75), edge = smoothstep(.10, .0, depth + .05 * (noise(vec2(rock.x * 22., 1.)) - .5));
#if EYE == 6
  c = mix(vec3(.115, .070, .085), vec3(.010, .022, .066), pow(up, .55)) * 1.1 + stars * vec3(.8, .9, 1.); c += vec3(.10, .055, .03) * exp(-u * 26.) * .8;
  c = mix(c, vec3(.022, .030, .060), tw); c += vec3(1.6, .16, .08) * exp(-pow(length(t - vec2(0., uTower.z)) / .0016, 2.)) * (.55 + .45 * sin(uTime * 2.4)) + vec3(1., .10, .05) * exp(-pow(length(t - vec2(0., uTower.z * .655)) / .0013, 2.)) * .8;
  c = mix(c, vec3(.018, .026, .054), hill1); c = mix(c, vec3(.010, .017, .034), hill2); if (u < 0.) c = vec3(.009, .016, .030); c += (dot1 * 1.5 + halo * .12) * mix(vec3(1., .58, .24), vec3(1., .86, .62), lamp.z);
  if (lawn) { float spill = exp(-pow((g.x - 4.8) / 7.5, 2.)) * exp(-g.y * .11); vec3 grass = vec3(.020, .040, .026) * blades + vec3(.16, .115, .045) * blades * spill * uPower * .55; c = mix(c, grass, near); }
  c = mix(c, vec3(.008, .016, .022), leaf); c = mix(c, vec3(.05, .055, .075), ms);
  vec3 soil = mix(vec3(.078, .046, .030), vec3(.040, .026, .022), smoothstep(.0, 1.6, depth)) * (.65 + .5 * layer + .25 * crumbs) + stones * vec3(.050, .044, .040); soil = mix(soil, vec3(.040, .070, .028) * (.7 + .5 * crumbs), edge);
#elif EYE == 0
  float r = top, ring = .5 + .5 * sin(r * 118. - uTurn), fall = exp(-r * 3.4); vec2 w = vec2(az * .8 + el * 1.3, el * 1.1 - az * .9) ; float milk = exp(-pow((w.y - .22 + .05 * cloud(w * 7.)) * 7., 2.)) * (.5 + .7 * cloud(w * 16.));
  vec3 sky = uInk0 * (.060 + .42 * fall * (.45 + .75 * ring)) + vec3(.40, .10, .12) * milk * .16; c = sky; c = mix(c, c * .55 + vec3(.020, .006, .008), hill1 * .8); c = mix(c, c * .62, hill2 * .8); if (u < 0.) c = c * .45 + uInk0 * .03 * (1. + ring * fall); c += uInk0 * dot1 * .22;
  c = mix(c, vec3(1.5, .55, .22), tw * .9); c += vec3(2.4, 1.05, .36) * (exp(-pow(r / .006, 2.)) * 1.6 + .42 * exp(-r * 40.)) ; if (lawn) c = mix(c, uInk0 * (.045 + .09 * fall * (.4 + .8 * ring)) * blades * 1.5, near * .8); c = mix(c, uInk0 * .10, leaf * .35); c = mix(c, vec3(.45, .12, .05), ms * .6);
  vec3 soil = uInk0 * .16 * exp(-depth * .8) * (.7 + .4 * layer + .2 * crumbs) * (.55 + .5 * ring * 0. + .3) + vec3(.012, .005, .008);
#elif EYE == 1
  c = mix(vec3(.040, .008, .040), vec3(.008, .004, .022), pow(up, .6)); vec3 beams = vec3(0.);
  for (int i = 0; i < 6; i++) { vec2 at = i == 0 ? vec2(uMast.x, uMast.y + uMast.z * .90) : vec2(uTower.x + float(i - 3) * .125 + .03 * sin(float(i) * 5.), .012 + .012 * hash(vec2(float(i), 2.))), q = vec2(az, u) - at; float size = i == 0 ? 1. : .34, l = length(q) / size, a = atan(q.y, q.x), lobe = pow(abs(cos(a)), 7.) + .16, ring = .5 + .5 * sin(l * 300. - uTurn * 1.6 + float(i)); vec3 ink = mix(uInk0 * uShow.x, uInk1 * uShow.y, i == 0 ? .5 : hash(vec2(float(i), 8.))) ; beams += ink * (lobe * exp(-l * 13.) * (.35 + .65 * ring) * .85 + 1.7 * exp(-pow(l / .0060, 2.))) * (i == 0 ? 1. : .8); }
  c = mix(c, vec3(.028, .006, .030), hill1 * .85); c = mix(c, vec3(.015, .004, .020), hill2); if (u < 0.) c = vec3(.012, .004, .020); c += beams; c += dot1 * vec3(1., .25, .6) * .35; c = mix(c, vec3(.10, .02, .07), tw * .8); if (lawn) c = mix(c, (vec3(.018, .005, .022) + beams * .25) * blades, near); c = mix(c, vec3(.05, .012, .05), leaf * .85); c = mix(c, vec3(.9, .35, .75), ms * .8);
  vec3 soil = vec3(.022, .007, .024) * (.7 + .5 * layer + .3 * crumbs) + stones * .008;
#elif EYE == 2
  c = mix(vec3(.017, .017, .040), vec3(.004, .006, .020), pow(up, .5)); c = mix(c, vec3(.010, .011, .028), hill1); c = mix(c, vec3(.006, .007, .020), hill2); if (u < 0.) c = vec3(.005, .006, .018);
  vec3 tint = mix(uInk0, uInk1, step(.55, lamp.z)), tint2 = mix(uInk0, uInk1, step(.6, lamp2.z)); c += tint * dot1 * 1.7 * (.75 + .25 * sin(uTime * 3. + lamp.z * 40.)) + tint2 * halo * .32; c = mix(c, vec3(.012, .013, .034), tw * .8);
  if (lawn) { float spill = exp(-pow((g.x - 4.6) / 5.5, 2.)) * exp(-g.y * .10); c = mix(c, vec3(.006, .009, .022) * blades + (uInk0 * uShow.x + uInk1 * .3 * uShow.y) * .10 * spill * blades * uPower, near); } c = mix(c, vec3(.004, .005, .016), leaf); c = mix(c, vec3(.016, .017, .040), ms);
  vec3 soil = vec3(.013, .012, .026) * (.7 + .55 * layer + .35 * crumbs) + stones * vec3(.008, .008, .015);
#elif EYE == 3
  c = mix(vec3(.020, .085, .10), vec3(.002, .010, .018), pow(up, .7)); c = mix(c, vec3(.035, .110, .115), hill1); c = mix(c, vec3(.028, .092, .098), hill2); if (u < 0.) c = vec3(.026, .085, .09); c += dot1 * vec3(.1, .2, .2); c = mix(c, vec3(.004, .018, .026), tw); if (lawn) c = mix(c, vec3(.040, .125, .125) * blades, near); c = mix(c, vec3(.055, .16, .155), leaf); c = mix(c, vec3(.005, .02, .03), ms);
  vec3 soil = vec3(.018, .060, .064) * (.7 + .5 * layer + .3 * crumbs) + stones * vec3(.010, .025, .025);
#elif EYE == 4
  c = mix(vec3(.050, .010, .155), vec3(.006, .003, .040), pow(up, .55)); c = mix(c, vec3(.080, .012, .200), hill1); c = mix(c, vec3(.105, .014, .225), hill2); if (u < 0.) c = vec3(.10, .013, .22); c += dot1 * vec3(1., .45, .1) * .9; c = mix(c, vec3(.05, .008, .13), tw); if (lawn) c = mix(c, vec3(.115, .014, .235) * (.7 + .45 * blades), near); c = mix(c, vec3(.19, .018, .30), leaf); c = mix(c, vec3(.08, .012, .18), ms);
  vec3 soil = mix(vec3(.10, .013, .22), vec3(.24, .020, .33), smoothstep(0., 2.2, depth)) * (.72 + .4 * layer + .15 * crumbs);
#elif EYE == 5
  c = mix(vec3(.030, .006, .014), vec3(.010, .002, .008), pow(up, .5)) + stars * vec3(.7, .3, .3); c = mix(c, vec3(.022, .004, .011), hill1); c = mix(c, vec3(.016, .003, .009), hill2); if (u < 0.) c = vec3(.014, .003, .008); c += dot1 * vec3(1., .35, .25) * .9; c = mix(c, vec3(.03, .006, .014), tw); if (lawn) c = mix(c, vec3(.060, .012, .020) * blades, near); c = mix(c, vec3(.055, .012, .022), leaf); c = mix(c, vec3(.04, .008, .018), ms);
  vec3 soil = vec3(.034, .007, .015) * (.7 + .5 * layer + .3 * crumbs) + stones * .01;
#elif EYE == 7
  c = mix(vec3(.018, .010, .050), vec3(.006, .004, .026), pow(up, .5)) + stars * vec3(.9, .85, 1.6) * 1.4; c = mix(c, vec3(.010, .006, .030), hill1); c = mix(c, vec3(.007, .004, .022), hill2); if (u < 0.) c = vec3(.006, .004, .020); c = mix(c, vec3(.010, .007, .032), tw); if (lawn) c = mix(c, vec3(.010, .007, .030) * blades, near); c = mix(c, vec3(.006, .004, .020), leaf); c = mix(c, vec3(.014, .010, .040), ms);
  vec3 soil = vec3(.012, .008, .030) * (.7 + .5 * layer + .3 * crumbs) + stones * .006;
#else
  c = mix(vec3(.010, .022, .046), vec3(.003, .007, .018), pow(up, .6)); c = mix(c, vec3(.008, .018, .038), hill1 * .7); if (u < 0.) c = vec3(.007, .016, .034); if (lawn) c = mix(c, vec3(.010, .022, .044) * blades, near * .8); c = mix(c, vec3(.030, .055, .09), tw * .6 + ms * .6);
  vec3 soil = vec3(.010, .020, .038) * (.7 + .5 * layer + .3 * crumbs) + stones * vec3(.012, .02, .03);
#endif
  if (earth) c = soil * (.18 + .82 * under);
  o = vec4(max(c, 0.), 3.6);
}`
export type Tower = { az: number; foot: number; high: number }
export class Land {
  readonly scene = new T.Scene(); readonly material: T.RawShaderMaterial
  constructor(eye: number, shared: Record<string, T.IUniform>) {
    this.material = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: LAND_VERTEX, fragmentShader: LAND, defines: { EYE: eye }, uniforms: shared, depthTest: false, depthWrite: false, toneMapped: false })
    this.scene.add(screen(this.material as unknown as T.ShaderMaterial))
  }
  dispose() { this.material.dispose() }
}
