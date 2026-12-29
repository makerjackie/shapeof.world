/**
 * A look into the pipe: rock cut open on both sides, the column of melt left whole, as clear as amber and lit from inside.
 * Bubbles are found by walking along each ray through a pattern of cells. Small ones are round; when they crowd, the walls between them
 * go flat and the melt becomes foam; where the foam is torn, the pieces drift apart and ash fills the gaps.
 * Lengths: the pipe is 2 wide. What happens at which height is told by a strip of numbers from model.ts.
 */
import * as T from 'three'
import { skyGlsl } from './dusk'
import { PACK } from './noise'
import { rockGlsl } from './rock'
import { Fill } from './stage'

export const ROWS = 256
export type PipeLook = {
  /** Middle of the view, height of the view, sideways shift of the pipe in half-screens. */
  y: number; tall: number; aside: number
  /** How far above the middle the eye is. */
  eye: number
  /** Heights the strip covers. */
  from: number; to: number
  /** Top of the melt, underside of the lid; lid tilt. */
  top: number; lid: number; tilt: number
  /** How far foam, pieces and big bubbles have travelled up. For the pieces: at the pace at which they come loose. */
  shift: number; flung: number; rise: number
  /** Height at which the foam tears. */
  tear: number
  /** Share of big, fast bubbles; strength of the light; ground level (above it is sky). */
  big: number; glow: number; ground: number
  /** How finely the bubbles are drawn: cells for each unit. */
  fine: number
  /** Scale of the layers in the rock: kilometres for each unit, and which height is sea level. */
  rock: number; sea: number
}
export class Pipe {
  /** Gas share, how torn, share of crystals, half width of the pipe. */
  readonly strip = new Float32Array(ROWS * 4)
  readonly look: PipeLook = { y: 0, tall: 3, aside: 0, eye: 0.28, from: -8, to: 8, top: 99, lid: 99, tilt: 0, shift: 0, flung: 0, rise: 0, tear: 99, big: 0, glow: 1, ground: 99, fine: 3.4, rock: 0.42, sea: -3.4 }
  private texture: T.DataTexture
  private half = new Uint16Array(ROWS * 4)
  private fill: Fill
  constructor(noise: T.Texture, cells: T.Texture, pack: { where: T.Texture; next: T.Texture; fine: number }, steps: number) {
    this.texture = new T.DataTexture(this.half, ROWS, 1, T.RGBAFormat, T.HalfFloatType); this.texture.minFilter = this.texture.magFilter = T.LinearFilter
    this.fill = new Fill(/* glsl */`#define PACK_ ${PACK.toFixed(1)}
#define TEXEL ${pack.fine.toFixed(1)}
#define CHUNK 4.2
/** A piece comes loose slowly and is swept along: this much faster for each unit it has climbed, up to a height. */
#define PULL .72
#define REACH 3.
uniform sampler3D uWhere, uNext; uniform sampler2D uStrip; uniform vec4 uView, uSpan, uMove, uMore, uRock; uniform float uTilt, uGlow; uniform vec2 uAspect; out vec4 o;
${skyGlsl}${rockGlsl}
vec4 row(float y) { return texture(uStrip, vec2((y - uSpan.x) / (uSpan.y - uSpan.x), .5)); }
#define FINE uMore.y
#define SOAK vec3(.24, .68, 2.3)
#define OWN vec3(.42, .105, .010)
/** The cell one stands in: the way to its middle, the way it faces the next one, how far that wall is, its number, its room. */
void cell(vec3 q, out vec3 to, out vec3 side, out float wall, out float id, out float room) {
  vec3 at = (floor(q * TEXEL) + .5) / TEXEL; vec4 a = texture(uWhere, at / PACK_), b = texture(uNext, at / PACK_); vec3 u = at + a.xyz - q, v = at + b.xyz - q; float uu = dot(u, u), vv = dot(v, v);
  if (vv < uu) { vec3 t = u; u = v; v = t; a.w = b.w; } side = v - u; float l = max(length(side), 1e-4); side /= l; wall = abs(vv - uu) * .5 / l; to = u; id = floor(a.w) / 63.; room = fract(a.w);
}
/** Above zero in gas, below zero in melt, in cells; n points into the gas. */
float bubbles(vec3 q, float phi, float few, float size, out vec3 n) {
  vec3 to, side; float wall, id, room; cell(q, to, side, wall, id, room); float far = length(to); n = to / max(far, 1e-4); if (id > few) return -wall - .015;
  float full = smoothstep(.30, .52, phi), r = pow(clamp(phi, 0., 1.) * .2387, .33333) * size; r = mix(min(r * mix(.62, 1.24, fract(id * 23.7)), room * .97), r * 1.12, full) * smoothstep(few, few - .10, id);
  float a = r - far; if (full < .01) return a; float b = wall - mix(.060, .020, smoothstep(.45, .8, phi)), k = .13 * full, h = clamp(.5 + .5 * (b - a) / k, 0., 1.); n = normalize(mix(-side, n, h) + 1e-5); return mix(mix(b, a, h) - k * h * (1. - h), a, step(full, .02));
}
float gas(vec3 p, float phi, out vec3 n) {
  n = vec3(0., 1., 0.); if (phi < .0005) return -.3; float g = bubbles((p - vec3(0., uMove.x, 0.)) * FINE, phi, .05 + phi * 3.6, 1., n) / FINE;
  if (uMore.x > 0.) { vec3 m; float k = FINE * .40, big = bubbles((p - vec3(.3, uMove.z, .1)) * k, min(.28, phi * 2.2), .55, uMore.x * 1.15, m) / k; if (big > g) { g = big; n = m; } } return g;
}
/** Where along its way the stuff now at this height came loose. The faster it goes, the more it is drawn out and the further apart the pieces are. */
float way(float y) { float h = y - uMore.z; return (h < 0. ? h : h < REACH ? log(1. + PULL * h) / PULL : log(1. + PULL * REACH) / PULL + (h - REACH) / (1. + PULL * REACH)) - uMove.y; }
/** The pattern of the pieces is read aslant, so that what flies past does not come round again a second later. */
vec3 aslant(vec3 q) { q.xy = mat2(.9323, .3616, -.3616, .9323) * q.xy; q.yz = mat2(.9582, .2860, -.2860, .9582) * q.yz; return q; }
vec3 upright(vec3 v) { v.yz = mat2(.9582, -.2860, .2860, .9582) * v.yz; v.xy = mat2(.9323, -.3616, .3616, .9323) * v.xy; return v; }
/** Above zero between the torn pieces: cracks run along the walls of the foam, then every piece shrinks to a blunt head with a tail trailing below. None is sliced by the glass. */
float gap(vec3 p, float torn) {
  vec3 q = vec3(p.x, way(p.y), p.z), to, side; float wall, id, room; cell(aslant(q * CHUNK), to, side, wall, id, room); to = upright(to); float tail = smoothstep(.10, .80, torn), rough = ((rn(q * .8) - .5) * .30 + (rn(q * 2.3) - .5) * .22 + (rn(q * 5.1) - .5) * .07) * smoothstep(0., .25, torn), out_ = max(length(p.xz) - .74, 0.), low = max(to.y, 0.);
  vec3 d = vec3(to.x * (1. + 1.5 * low * tail), to.y * (to.y > 0. ? mix(1., .56, tail) : mix(1., 1.2, tail)), to.z * (1. + 1.5 * low * tail)); float r = mix(1.3, mix(.47, .05, sqrt(id)), smoothstep(0., .9, torn));
  return (max(length(d) - r, mix(-.03, .10, tail) - wall) + rough + out_ * out_ * 9. * smoothstep(.05, .5, torn)) * .66 / CHUNK;
}
/** Crystals: little tablets lying every way, packed tight when there are many. Above zero inside one. */
float crystal(vec3 p, float share, out vec3 n, out float id) {
  vec3 to, side; float wall, room; cell(p * 2.3, to, side, wall, id, room); if (id > share * 1.08) { n = side; return -max(wall, .02) * .4; }
  float a = id * 41., b = id * 97.; vec3 x = vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b)), z = normalize(cross(x, vec3(sin(a), .3, -cos(a) + .2))), y = cross(z, x), s = vec3(dot(to, x), dot(to, y), dot(to, z)), h = vec3(.62, .25 + .16 * fract(id * 13.), .44) * mix(.62, 1.25, share) * (.8 + .4 * fract(id * 5.3)), d = h - abs(s);
  float m = min(d.x, min(d.y, d.z)); n = -(m == d.x ? x * sign(s.x) : m == d.y ? y * sign(s.y) : z * sign(s.z)); if (wall - .018 < m) { m = wall - .018; n = side; } return m * .42;
}
vec3 gapSlope(vec3 p, float torn) { float e = .025, a = gap(p, torn); return normalize(vec3(gap(p + vec3(e, 0., 0.), torn) - a, gap(p + vec3(0., e, 0.), torn) - a, gap(p + vec3(0., 0., e), torn) - a) + 1e-6); }
/** What a shiny inner wall mirrors: heat from below, and a small cool window high on the left. */
vec3 mirror(vec3 r, float hot) { vec3 c = mix(vec3(.050, .008, .004), vec3(1.15, .34, .050), pow(clamp(.5 - .5 * r.y + r.z * -.12, 0., 1.), 2.2)) * hot; float w = dot(r, normalize(vec3(-.50, .62, .60))); return c + vec3(.62, .50, .42) * smoothstep(.93, .985, w) + vec3(.10, .08, .09) * smoothstep(.55, .95, w); }
vec3 wallRock(vec2 p, float half_, out float bump) { float y = (p.y - uRock.y) * uRock.x, r = abs(p.x) * uRock.x * .8 + .04; return rockLayers(r, y, p.x > 0. ? 1. : 0., bump); }
void main() {
  vec2 s = (vUv * 2. - 1.) * uAspect; s.x -= uView.z * uAspect.x; float far = 5.2; vec3 eye = vec3(-uView.z * .55, uView.x + uView.w, far), aim = vec3(s * uView.y * .5, 0.); aim.y += uView.x; vec3 dir = normalize(aim - eye);
  float y0 = aim.y; vec4 here = row(y0); float R = max(here.w, .02); vec3 col; 
  // The cut face of the rock, or the sky above the ground.
  { float bump, side = abs(aim.x) - R - (rn(vec3(aim.xy * .7, .6)) - .5) * .22 * smoothstep(0., .3, abs(aim.x) - R); vec3 rock = wallRock(aim.xy, R, bump); float g1 = rn(vec3(aim.xy * vec2(1.6, 2.3), .8)), g2 = rn(vec3(aim.xy * vec2(4.9, 6.1), .2)), g3 = texture(uNoise, vec3(aim.xy * 12.7, .5)).g; vec4 split = texture(uCells, vec3(aim.xy * vec2(.42, .62), .37)); rock *= .60 + .40 * g1 + .36 * g2 + .24 * (g3 - .4); rock *= mix(.55, 1., smoothstep(.0, .07, split.g + (g2 - .5) * .12)); float e = .02; float gx = (rn(vec3(aim.x + e, aim.y, 1.) * .45) - rn(vec3(aim.x - e, aim.y, 1.) * .45)) / e * .055 + (rn(vec3(aim.x + e, aim.y, 1.) * 1.7) - rn(vec3(aim.x - e, aim.y, 1.) * 1.7)) / e * .012 + (g2 - rn(vec3(aim.x - .012, aim.y + .008, .2) * vec3(4.9, 6.1, 1.))) * .5 + (g3 - texture(uNoise, vec3(aim.xy * 12.7 + vec2(-.06, .04), .5)).g) * .17; float toward = clamp(.72 - gx * sign(aim.x) * 1.6 + (bump - .3) * .3, .08, 1.7);
    float near = exp(-max(side, 0.) * 1.25), fall = 1. / (1. + max(side, 0.) * max(side, 0.) * 2.8); float heat = mix(.35, 1., smoothstep(.9, .1, here.y)); col = rock * (vec3(.040, .050, .090) + vec3(2.0, .70, .22) * uGlow * fall * toward * heat * .56) * (.78 + .36 * bump);
    col += ember(clamp(1.02 - side * 7.5 + (rn(vec3(aim.xy * 1.7, .3)) - .5) * .9, 0., 1.)) * .55 * uGlow * heat; col *= smoothstep(-.02, .05, side + .02) * .8 + .2; col = mix(col, col * vec3(1., .50, .36), near * .5);
    if (aim.y > uSpan.z - .4) { float ground = uSpan.z - max(abs(aim.x) - R, 0.) * .34 + (rn(vec3(aim.x * .6, 0., .2)) - .5) * .5; vec3 sky = skyFull(normalize(vec3(aim.x * .10, .30 + (aim.y - uSpan.z) * .05, -1.)), uTime); col = mix(col, sky + vec3(1.2, .34, .06) * uGlow * exp(-length(vec2(aim.x * .5, aim.y - uSpan.z)) * .9) * .5, smoothstep(-.02, .02, aim.y - ground)); } }
  // Through the column of melt.
  float a = dot(dir.xz, dir.xz), bb = dot(eye.xz, dir.xz), k = bb * bb - a * (dot(eye.xz, eye.xz) - R * R);
  if (k > 0.) {
    k = sqrt(k); float t0 = (-bb - k) / a, t1 = (-bb + k) / a, len = t1 - t0; vec3 p0 = eye + dir * t0; vec3 light = vec3(0.), clear = vec3(1.); float lidTop = uSpan.w == 99. ? 200. : uMove.w + 1.55, top = uSpan.w; vec3 back = vec3(0.); bool stop = false;
    float tl = 1e9; float tiltY = uTilt * p0.x; if (p0.y > uMove.w + tiltY && p0.y < lidTop + tiltY) { tl = t0; } else if (dir.y > 0. && p0.y < uMove.w) { float h = (uMove.w + tiltY - eye.y) / dir.y; if (h > t0 && h < t1) tl = h; } else if (dir.y < 0. && p0.y > lidTop) { float h = (lidTop + tiltY - eye.y) / dir.y; if (h > t0 && h < t1) tl = h; }
    float end = min(t1, tl), t = t0, was = -1., wasT = t0, wasGap = -1., wave = .16 * (1. + 2.4 * uMore.x); int hits = 0; vec3 gn, oldN = vec3(0., 1., 0.); bool wasOpen = false, first = true;
    #define SHINE(N, STRONG) { float face = abs(dot(N, dir)), ring = smoothstep(.76, .44, face) * STRONG; vec3 r = reflect(dir, N); light += clear * (ring * mirror(r, uGlow) + vec3(1.6, 1.3, 1.05) * .34 * STRONG * spark * smoothstep(.945, .97, dot(r, normalize(vec3(-.50, .62, .60)))) + pow(1. - face, 3.) * vec3(.9, .42, .10) * .10 * uGlow); clear *= 1. - ring * .86; }
    for (int i = 0; i < ${steps}; i++) {
      if (t > end || clear.r < .015) break; vec3 p = eye + dir * t; vec4 w = row(p.y); float surface = top + (texture(uCells, vec3(p.x * .22, uTime * .02, p.z * .22)).r - .5) * wave + .02 * sin(p.x * 3. + uTime * 1.3), over = p.y - surface, tear = w.y > .001 ? gap(p, w.y) : -1.; bool open = over > 0. || tear > 0.; float l = t - wasT, step_ = .09, spark = 1. - .9 * smoothstep(.34, .5, w.x);
      if (open) {
        if (w.y > .01 && over < 0.) {
          // The throat above the tear is dark with ash. What shines in it is the melt itself: that is how one sees it fly.
          float m0 = way(p.y), hot = exp(-max(p.y - uMore.z, 0.) * 1.9); vec3 f = vec3(p.x * .40, (m0 - uMove.y * .35) * .40, p.z * .40); vec2 m = texture(uNoise, f).rg, m2 = texture(uNoise, f * vec3(2.6, 2.1, 2.6) + .4).rg;
          float body = m.r * .60 + m.g * .26 + m2.g * .32, ash = smoothstep(.44, .84, body) * smoothstep(.05, .6, w.y) * 2.8, tau = exp(-ash * l);
          light += clear * (1. - tau) * (vec3(.052, .030, .029) * (.5 + body) + vec3(.95, .23, .035) * hot) * uGlow; clear *= tau;
          // Bright grains rush up faster than the pieces: dots low down, long lines where they are fast. The jet is fiercest in the middle.
          float axis = exp(-dot(p.xz, p.xz) * 1.6); vec3 run = vec3(p.x * 2.4, (m0 - uMove.y * .8) * .95, p.z * 2.4); float dash = smoothstep(.66, .90, texture(uNoise, run).g * .72 + texture(uNoise, run * vec3(2.3, 1.7, 2.3) + .37).g * .34);
          light += clear * (ember(.93) * 7. * dash * (.35 + hot) * (.4 + .8 * axis) + vec3(1.5, .46, .075) * axis * (.045 + 1.2 * hot)) * l * uGlow * smoothstep(.0, .3, w.y); }
        step_ = max(over > 0. ? min(over, .3) : tear, .016) * .75; was = 1.;
      } else {
        if (((wasOpen && !first && wasGap > 0.) || (first && w.y > .42)) && over < 0.) {
          // The torn side of a piece: hot where it has just come open, a pale crust full of holes a moment later.
          float lo = wasT, hi = t; if (!first) for (int j = 0; j < 6; j++) { float mid = (lo + hi) * .5; if (gap(eye + dir * mid, w.y) > 0.) lo = mid; else hi = mid; } vec3 q = first ? p : eye + dir * hi, n = first ? normalize(vec3(p.x, 0., p.z) + (vec3(rn(p * 1.3), rn(p * 1.3 + .3), rn(p * 1.3 + .6)) - .5) * 1.8) : -gapSlope(q, w.y); vec3 b, own = vec3(q.x, way(q.y), q.z); float up = q.y - uMore.z, hot = exp(-max(up, 0.) * 1.1), hole = smoothstep(-.02, .05, gas(own * 2.4 + vec3(0., uMove.x, 0.), max(w.x, .4), b)), cool = smoothstep(.1, 2.6, up + (rn(own * .7) - .5) * 1.6), crust = smoothstep(.42, .66, rn(own * 2.3) + .16 * cool), round_ = .35 + .65 * max(-dot(n, dir), 0.);
          vec3 skin = ember(mix(.98, .60, cool) * (.88 + .24 * rn(own * 2.9)) - .10 * hole) * round_ * mix(1., .16, crust * (.35 + .65 * cool)) + vec3(.55, .14, .025) * hot * max(-n.y, 0.) + vec3(.10, .10, .13) * pow(max(dot(n, normalize(vec3(-.5, .6, .6))), 0.), 1.5); skin *= uGlow; light += clear * skin * smoothstep(.04, .3, w.y); clear *= smoothstep(.3, .04, w.y); was = -1.; if (clear.r < .015) break; }
        if (wasOpen && !first && over < 0. && w.y < .01) {
          // The free surface: a thin dark skin, torn into bright cracks where bubbles come through.
          vec3 q = eye + dir * (t - l * clamp(-over / max(l * abs(dir.y), 1e-3), 0., 1.)); vec4 c = texture(uCells, vec3(q.x * .17 + uTime * .010, uTime * .012, q.z * .17)); float crack = smoothstep(.16, .02, c.g + (rn(vec3(q.xz * .9, uTime * .03)) - .5) * .16), skin_ = (1. - crack) * smoothstep(.95, .6, length(q.xz) / R) * .72; vec3 n = normalize(vec3((rn(vec3(q.xz * 1.1, uTime * .05)) - .5) * .7, 1., (rn(vec3(q.zx * 1.1, uTime * .05 + .5)) - .5) * .7)); light += clear * (vec3(.20, .062, .022) * (.6 + .8 * rn(vec3(q.xz * 2.3, .3))) * skin_ + ember(.9) * crack * .55 + mirror(reflect(dir, n), uGlow) * .22 * pow(1. - abs(dot(n, dir)), 3.)); clear *= 1. - skin_ * .92; was = -1.; }
        float hard = -1.; if (w.z > .001) { vec3 cn; float id; hard = crystal(p, w.z, cn, id); if (hard > 0.) { vec3 tone = id < w.z * .55 ? vec3(.60, .50, .42) : id < w.z * .8 ? vec3(.115, .10, .085) : vec3(.42, .19, .11); vec3 n = dot(cn, dir) > 0. ? -cn : cn; float grain = rn(p * vec3(2.4, 7., 2.4) + id * 9.), rim = smoothstep(.030, .0, hard - .004); light += clear * tone * (vec3(1.9, .62, .13) * uGlow * (.13 + .8 * max(-n.y, 0.) + .25 * max(-n.x * sign(p.x), 0.) + .35 * rim) + vec3(.34, .33, .38) * pow(max(dot(n, normalize(vec3(-.5, .6, .6))), 0.), 1.5)) * (.65 + .7 * grain); clear = vec3(0.); break; } }
        float g = gas(p, w.x, gn); bool in_ = g > 0., wasIn = was > 0.; float melt = in_ ? 0. : l;
        if (in_ != wasIn && !first && !wasOpen) { float hit = mix(wasT, t, clamp(was / (was - g), 0., 1.)); melt = in_ ? hit - wasT : t - hit; hits++; vec3 n = in_ ? gn : oldN; SHINE(n, (in_ ? 1. : .55)) if (hits > 10) { light += clear * vec3(.62, .20, .030) * uGlow * smoothstep(1.1, .1, abs(aim.x) / R); clear = vec3(0.); break; } }
        vec3 tau = exp(-SOAK * melt); light += clear * (1. - tau) * OWN * uGlow; clear *= tau; was = g; oldN = gn; step_ = min(max(abs(g) * .94, .0045), min(tear > -.9 ? max(-tear, .02) : .3, w.z > .001 ? max(-hard, .012) : .3));
      }
      wasOpen = open; wasGap = tear; wasT = t; first = false; t += min(step_, .16);
    }
    // What is behind it all: the lid, or the far side of the pipe.
    vec3 pe = eye + dir * min(end, 1e3); vec4 we = row(pe.y);
    if (tl < t1) {
      // The plug: old, cold rock in blocks, its foot glowing.
      bool front = tl == t0; vec3 q = vec3(pe.x, pe.y - uMove.w - tiltY, pe.z), n0 = front ? normalize(vec3(pe.x, 0., pe.z)) : vec3(0., dir.y > 0. ? -1. : 1., 0.); vec4 c = texture(uCells, q * vec3(.105, .080, .105) + .31), d = texture(uCells, q * .29 + .7); vec3 e = vec3(.004, 0., 0.); float s0 = c.g, crack = smoothstep(.10, .015, c.g + (rn(q * 1.4) - .5) * .06), fine_ = smoothstep(.07, .0, d.g + (rn(q * 3.) - .5) * .05) * .6;
      vec3 nn = normalize(n0 + (vec3(rn(q * .8), rn(q * .8 + .3), rn(q * .8 + .6)) - .5) * 1.3 + (vec3(rn(q * 3.1), rn(q * 3.1 + .3), rn(q * 3.1 + .6)) - .5) * .7 ); vec3 stone = mix(vec3(.17, .175, .195), vec3(.28, .255, .245), smoothstep(.4, .6, rn(q * .5))) * (.62 + .75 * rn(q * 2.2)) * (1. - .30 * fine_); float up = max(q.y, 0.), foot = front ? exp(-up * 2.1) : 1.;
      back = stone * (vec3(.62, .74, 1.05) * max(dot(nn, normalize(vec3(-.62, .55, .56))), 0.) * 1.15 + vec3(.10, .11, .16) + vec3(2.7, .82, .16) * uGlow * foot * (.50 - .42 * nn.y + (front ? 0. : .5))); back *= 1. - .85 * crack; back += ember(clamp(1.05 - up * 1.5, 0., 1.)) * crack * 1.3 * uGlow * foot; back += ember(clamp(1. - up * 7. + (rn(q * 2.) - .5) * .9, 0., 1.)) * .7 * uGlow * (front ? 1. : .45); if (front) back *= mix(.12, 1., smoothstep(1., .955, abs(pe.x) / R));
    }
    else { float sway = rn(vec3(pe.x * .16, pe.y * .10 - uMove.x * .1, .7)) - .5, core = (.20 + .95 * exp(-pow(aim.x / R * 1.45 + sway * 1.1, 2.))) * mix(1.25, .55, smoothstep(-.5, .5, (aim.y - uView.x) / uView.y)) * (1. + sway * 1.6); float bump, turn = atan(pe.x, -pe.z); vec3 stone = rockLayers(.35 + turn * .12, (pe.y - uRock.y) * uRock.x, .7, bump); { float drip = texture(uNoise, vec3(turn * .9, pe.y * .10, .4)).g, grit = rn(vec3(turn * 1.3, pe.y * .62, .1)); stone = mix(stone, vec3(.17, .11, .095), .62) * (.45 + 1.1 * grit) * (.7 + .6 * drip) * (.5 + .6 * rn(vec3(turn * 3.7, pe.y * 1.7, .6)) + .4 * rn(vec3(turn * 9., pe.y * 4.3, .3))); } float molten = 1. - smoothstep(0., .6, we.y); if (pe.y > top) molten = 0.; float up = pe.y > top ? exp(-(pe.y - top) * .9) : mix(.55, .22 + .6 * exp(-max(pe.y - uMore.z, 0.) * 1.5), step(.001, we.y)); back = mix(stone * (vec3(2.3, .66, .14) * uGlow * up * up * .85 + vec3(.05, .06, .10)) * (.6 + .5 * bump) + ember(.6) * .28 * uGlow * exp(-max(pe.y - top, 0.) * 7.), vec3(1.62 * core, .80 * core * core, .235 * core * core * core) * uGlow * 1.25 * (1. - .45 * we.z), molten);
      if (pe.y > uSpan.z - .1) back = mix(back, vec3(.17, .10, .095) + vec3(.9, .24, .04) * uGlow * exp(-(pe.y - uSpan.z + .1) * 1.1) * .7, smoothstep(uSpan.z - .1, uSpan.z + .1, pe.y)); }
    light += clear * back; float edge = smoothstep(1., .90, abs(aim.x) / R); light = mix(light * vec3(.75, .42, .30), light, edge); float soft_ = smoothstep(1.004, .992, abs(aim.x) / R);
    // Out in the open there is no pipe: the smoke ends in billows of its own.
    if (aim.y > uSpan.z - .5) { float up = smoothstep(uSpan.z - .5, uSpan.z + .5, aim.y); vec2 b = texture(uNoise, vec3(aim.x * .34, (aim.y - uMove.y * 1.65) * .30, .2)).rg; float w = abs(aim.x) / R + ((.5 - b.r) * .5 + (.5 - b.g) * .62) * up; soft_ = mix(soft_, smoothstep(.90, .74, w), up); light = mix(light, light * .55 + vec3(.13, .095, .10), smoothstep(.45, .85, w) * up); }
    // The skin of the column, where it leans away from us.
    if (tl > t0 && p0.y < top && here.y < .5) { vec3 nn = normalize(vec3(p0.x, 0., p0.z)); float f = pow(clamp(1. - abs(dot(nn, dir)), 0., 1.), 4.); light = mix(light, mirror(reflect(dir, nn), uGlow), f * .45 * (1. - here.y * 2.)); }
    col = mix(col, light, soft_);
  }
  o = vec4(max(col, 0.), 1.);
}`, { uStrip: { value: this.texture }, uNoise: { value: noise }, uCells: { value: cells }, uWhere: { value: pack.where }, uNext: { value: pack.next }, uTime: { value: 0 }, uHot: { value: 1 }, uView: { value: new T.Vector4() }, uSpan: { value: new T.Vector4() }, uMove: { value: new T.Vector4() }, uMore: { value: new T.Vector4() }, uRock: { value: new T.Vector4() }, uTilt: { value: 0 }, uGlow: { value: 1 }, uAspect: { value: new T.Vector2() } })
  }
  warm(gl: T.WebGLRenderer) { return this.fill.warm(gl) }
  draw(gl: T.WebGLRenderer, time: number, aspect: number) {
    const l = this.look, u = this.fill.u; for (let k = 0; k < this.strip.length; k++) this.half[k] = T.DataUtils.toHalfFloat(this.strip[k]); this.texture.needsUpdate = true
    // The strip shares the pattern's own period, so long journeys do not lose precision.
    const turn = (v: number, by: number) => ((v % by) + by) % by
    u.uView.value.set(l.y, l.tall, l.aside, l.eye); u.uSpan.value.set(l.from, l.to, l.ground, l.top); u.uMove.value.set(turn(l.shift, PACK / l.fine), l.flung, turn(l.rise, PACK / (l.fine * 0.4)), l.lid); u.uMore.value.set(l.big, l.fine, l.tear, 0); u.uRock.value.set(l.rock, l.sea, 0, 0); u.uTilt.value = l.tilt; u.uGlow.value = l.glow; u.uTime.value = time; u.uAspect.value.set(aspect, 1); this.fill.draw(gl)
  }
  dispose() { this.texture.dispose(); this.fill.dispose() }
}
