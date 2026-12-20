/**
 * The ground around the student: artificial turf and the red 400 m track of a Hangzhou school,
 * the campus around it and the streets and housing beyond (示意: a fictional campus at the
 * hub's site, not a map), merging into the far-field colour.
 *
 * Everything is analytic, in metres relative to the person (east, north), drawn on the ground
 * node's own tiles. Each detail level is a zero-mean modulation weighted by its projected size
 * (detailWeight), so below ~1.5 px it merges into the average of the level above: no texture
 * tiles, no band fades. Shadows: the student's (and his hand's) are baked maps from the one Sun;
 * buildings and trees cast analytic shadows along the same Sun direction.
 *
 * Track: IAAF standard 400 m — straights 84.39 m, inner radius 36.5 m, 8 lanes × 1.22 m, 5 cm
 * lines. The inner kerb of the south straight runs 0.6 m south of HOME.
 */
import { Mesh, Vector2, Vector4 } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { PERSON_LAYOUT } from '../../engine/human-layout'
import { getNode } from '../../engine/scale-graph'
import { R_EARTH_M } from '../../engine/spike-graph'
import { SUN_ENU } from '../../engine/sun'
import { flatTile, sphereTileGeometry, type RingsFlag } from '../body'
import { EARTH_GLSL } from '../earth-glsl'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_VERT, worldMaterial } from '../shaders'
import { earthFrameUniforms } from '../solar'
import type { VisualContext, VisualFactory } from '../visual-types'
import { humanAssets } from './assets'
import { AMBIENT } from './person'

/** Track centre (person frame, m): the south straight's inner kerb is 0.6 m south of HOME, HOME 12 m west of the straight's middle. */
export const TRACK_CENTRE: [number, number] = [12.0, 36.5 - 0.6]
export const TRACK = { halfStraight: 84.39 / 2, radius: 36.5, lanes: 8, lane: 1.22 }

/** Shadow offset per metre of height (the tip of a 1 m pole's shadow), from the one Sun. */
const SHADOW_PER_M: [number, number] = [-SUN_ENU[0] / SUN_ENU[2], -SUN_ENU[1] / SUN_ENU[2]]

const FIELD_GLSL = /* glsl */ `
uniform vec2 uTrackC;
uniform vec2 uShadowV;
uniform sampler2D tGround;
uniform sampler2D tGroundHand;
uniform vec4 uGroundRect;
uniform vec4 uHandRect;
uniform float uHasMaps;

// ---- helpers ----
float sdBox(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float fill(float sd, float fw) { return 1.0 - smoothstep(-0.5 * fw, 0.5 * fw, sd); }
float lineMask(float d, float halfW, float fw) { return 1.0 - smoothstep(halfW - 0.5 * fw, halfW + 0.5 * fw, abs(d)); }
// A line of half-width w: drawn at its true width while resolved, as its area fraction once thinner than a pixel.
float paint(float d, float w, float fw) {
  float cov = clamp(2.0 * w / max(fw, 1e-9), 0.0, 1.0);
  float thin = cov * (1.0 - smoothstep(0.5 * fw, 1.0 * fw, abs(d)));
  return mix(thin, lineMask(d, w, fw), smoothstep(1.0, 3.0, 2.0 * w / fw));
}
vec2 hash22b(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float hash11(float k) { return fract(sin(k * 12.9898 + 4.1414) * 43758.5453); }
// Is p in the shadow of a box (centre c, half size h, height z)? The box swept along the Sun.
float boxShadow(vec2 p, vec2 c, vec2 h, float z) {
  vec2 v = uShadowV * z;
  vec2 lo = p - c - h;
  vec2 hi = p - c + h;
  float t0 = 0.0, t1 = 1.0;
  for (int k = 0; k < 2; k++) {
    float vk = k == 0 ? v.x : v.y;
    float a = k == 0 ? lo.x : lo.y;
    float b = k == 0 ? hi.x : hi.y;
    if (abs(vk) < 1e-6) { if (a > 0.0 || b < 0.0) return 0.0; continue; }
    float ta = a / vk, tb = b / vk;
    t0 = max(t0, min(ta, tb));
    t1 = min(t1, max(ta, tb));
  }
  return t1 >= t0 ? 1.0 : 0.0;
}
// The Sun's direction (east, north, up) from the shadow vector.
vec3 sunENU() { return normalize(vec3(-uShadowV, 1.0)); }

// ---- artificial turf: clumps and tufts (octaves), then blades and black rubber crumb ----
vec3 turf(vec2 p, float fw, float stripe) {
  vec3 base = vec3(0.050, 0.124, 0.027) * (1.0 + 0.08 * stripe);
  float v = octave(p, 0.9, 0.10, fw) + octave(p, 0.27, 0.13, fw) + octave(p, 0.08, 0.15, fw)
          + octave(p, 0.024, 0.18, fw) + octave(p, 0.0075, 0.22, fw);
  float y = octave(p + 3.3, 0.55, 0.6, fw) + octave(p - 7.1, 0.06, 0.5, fw);
  vec3 col = base * (1.0 + v) * vec3(1.0 + 0.30 * y, 1.0 + 0.10 * y, 1.0 - 0.35 * y);
  float bw = detailWeight(0.0011, fw);
  if (bw > 0.0) {
    // blades: two per 3.4 mm cell, centred on their point, brushed roughly one way
    vec2 g = floor(p / 0.0034);
    float flow = 0.7 + 1.2 * (vnoise(p / 0.07) - 0.5);
    float cov = 0.0, tone = 0.0, top = -1.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = g + vec2(float(i), float(j));
      for (int k = 0; k < 2; k++) {
        vec2 h = hash22b(c * 1.37 + float(k) * 7.31);
        vec2 h2 = hash22b(c * 2.11 - float(k) * 3.7);
        vec2 o = (c + h) * 0.0034;
        float ang = flow + (h2.x - 0.5) * 1.8;
        vec2 dir = vec2(cos(ang), sin(ang));
        float L = 0.0021 + 0.0012 * h2.y;
        vec2 q = p - o;
        float t = clamp(dot(q, dir), -L, L);
        float w = 0.00062 * (1.0 - 0.55 * (t + L) / (2.0 * L));
        float m = 1.0 - smoothstep(w * 0.55, w, length(q - dir * t));
        if (m > 0.0 && h.x + h2.y > top) { top = h.x + h2.y; cov = max(cov, m); tone = (t + L) / (2.0 * L) + 0.3 * (h.y - 0.5); }
      }
    }
    float crumb = smoothstep(0.42, 0.58, vnoise(p / 0.0011 + 9.0));
    vec3 gapCol = mix(base * 0.42, vec3(0.018, 0.018, 0.018), crumb);
    vec3 det = mix(gapCol, col * (0.95 + 0.4 * tone), cov);
    col = mix(col, det / 0.88, bw);
  }
  return col;
}

// ---- polyurethane track: red with EPDM granules, the inner lane worn lighter ----
vec3 trackSurface(vec2 p, float fw, float d) {
  vec3 base = vec3(0.34, 0.052, 0.030);
  float v = octave(p, 3.0, 0.06, fw) + octave(p, 0.6, 0.06, fw) + octave(p, 0.08, 0.08, fw)
          + octave(p, 0.006, 0.22, fw) + octave(p, 0.0022, 0.30, fw);
  float worn = (1.0 - smoothstep(0.2, 0.9, d)) * (0.6 + 0.8 * vnoise(p / 2.0)) * detailWeight(1.2, fw);
  return base * (1.0 + v) * (1.0 + 0.10 * worn) + vec3(0.01, 0.006, 0.004) * worn;
}

float stadiumD(vec2 p) {
  vec2 q = p - uTrackC;
  q.x = max(abs(q.x) - ${TRACK.halfStraight.toFixed(3)}, 0.0);
  return length(q) - ${TRACK.radius.toFixed(2)};
}

// pitch markings (football, 100 × 64 m, IFAB Law 1) — line half-width 6 cm: touch and goal lines,
// halfway line, centre circle (9.15 m) and spot, penalty areas (16.5 × 40.32 m) with their spots
// (11 m) and arcs (9.15 m about the spot, outside the area), goal areas (5.5 × 18.32 m), corner
// arcs (1 m) and the goals (7.32 m between the posts, net ~2 m deep behind the line).
float pitchLines(vec2 p, float fw) {
  vec2 q = p - uTrackC;
  float w = 0.06;
  float m = 0.0;
  m = max(m, paint(sdBox(q, vec2(0.0), vec2(50.0, 32.0)), w, fw));
  m = max(m, paint(q.x, w, fw) * step(abs(q.y), 32.0));
  m = max(m, paint(length(q) - 9.15, w, fw));
  m = max(m, fill(length(q) - 0.11, fw));
  for (int s = -1; s <= 1; s += 2) {
    float sx = float(s);
    m = max(m, paint(sdBox(q, vec2(sx * (50.0 - 8.25), 0.0), vec2(8.25, 20.16)), w, fw));
    m = max(m, paint(sdBox(q, vec2(sx * (50.0 - 2.75), 0.0), vec2(2.75, 9.16)), w, fw));
    vec2 spot = vec2(sx * 39.0, 0.0);
    m = max(m, fill(length(q - spot) - 0.11, fw));
    m = max(m, paint(length(q - spot) - 9.15, w, fw) * step(0.0, 33.5 - sx * q.x));
    m = max(m, paint(sdBox(q, vec2(sx * 51.0, 0.0), vec2(1.0, 3.66)), w, fw) * step(0.0, sx * q.x - 50.0));
    for (int t = -1; t <= 1; t += 2) {
      vec2 corner = vec2(sx * 50.0, float(t) * 32.0);
      m = max(m, paint(length(q - corner) - 1.0, w, fw) * step(abs(q.x), 50.0) * step(abs(q.y), 32.0));
    }
  }
  return m;
}

// ---- trees ----
// A leafy crown seen from above: lumpy outline, lit on its Sun side (the dome's N·L relative to the
// flat ground's), leaf clusters merging by size. rgb = colour, a = coverage.
vec4 crown(vec2 q, float r, float seed, float fw) {
  vec2 l = q / r;
  float lump = (vnoise(l * 2.3 + seed * 17.0) - 0.5) * 0.35 + (vnoise(l * 5.1 - seed * 9.0) - 0.5) * 0.18 * detailWeight(r * 0.2, fw);
  float d = (length(l) - 1.0 - lump) * r;
  float cov = fill(d, fw);
  if (cov <= 0.0) return vec4(0.0);
  float z = sqrt(max(0.0, 1.0 - min(dot(l, l), 1.0)));
  vec3 n = normalize(vec3(l * 0.85, z + 0.15));
  vec3 s = sunENU();
  float lit = (0.30 + 0.70 * max(0.0, dot(n, s))) / (0.30 + 0.70 * s.z);
  float leaves = 1.0 + (vnoise(q / 0.5 + seed * 31.0) - 0.5) * 0.5 * detailWeight(0.5, fw) + (vnoise(q / 1.6 + seed) - 0.5) * 0.3 * detailWeight(1.6, fw);
  vec3 leaf = mix(vec3(0.030, 0.062, 0.022), vec3(0.045, 0.075, 0.020), fract(seed * 7.7));
  return vec4(leaf * lit * leaves, cov);
}

// The plane trees ringing the track, 16 m outside the kerb (55 around the loop).
const float RING_R = ${(TRACK.radius + 16).toFixed(2)};
const float HS = ${TRACK.halfStraight.toFixed(3)};
float ringPerim() { return 4.0 * HS + 2.0 * PI * RING_R; }
float ringS(vec2 q) {
  if (abs(q.x) <= HS) return q.y < 0.0 ? q.x + HS : 2.0 * HS + PI * RING_R + (HS - q.x);
  if (q.x > HS) return 2.0 * HS + (atan(q.y, q.x - HS) + 0.5 * PI) * RING_R;
  float a = atan(q.y, q.x + HS);
  a = a < 0.0 ? a + 2.0 * PI : a;
  return 4.0 * HS + PI * RING_R + (a - 0.5 * PI) * RING_R;
}
vec2 ringPt(float s) {
  float P = ringPerim();
  s = mod(s, P);
  if (s < 2.0 * HS) return vec2(s - HS, -RING_R);
  s -= 2.0 * HS;
  if (s < PI * RING_R) { float a = s / RING_R - 0.5 * PI; return vec2(HS, 0.0) + RING_R * vec2(cos(a), sin(a)); }
  s -= PI * RING_R;
  if (s < 2.0 * HS) return vec2(HS - s, RING_R);
  s -= 2.0 * HS;
  float a = s / RING_R + 0.5 * PI;
  return vec2(-HS, 0.0) + RING_R * vec2(cos(a), sin(a));
}
// rgb/a: the ring's crowns at q (track-centred); shadow: their shadow's density at q.
vec4 ringTrees(vec2 q, float fw) {
  float d = length(vec2(max(abs(q.x) - HS, 0.0), q.y)) - RING_R;
  if (abs(d) > 7.0) return vec4(0.0);
  float P = ringPerim();
  float N = 55.0;
  float sp = P / N;
  float k0 = floor(ringS(q) / sp + 0.5);
  vec4 o = vec4(0.0);
  for (int dk = -1; dk <= 1; dk++) {
    float k = mod(k0 + float(dk), N);
    float h = hash11(k + 0.5);
    vec2 c = ringPt(k * sp + (h - 0.5) * 2.0);
    float r = 3.3 + 1.7 * fract(h * 7.3);
    vec4 t = crown(q - c, r, h, fw);
    if (t.a > o.a) o = t;
  }
  return o;
}
float ringShadow(vec2 q, float fw) {
  vec4 t = ringTrees(q - uShadowV * 8.0, fw);
  // Daylight shadow under a crown: the sky still lights it (about half the sun-lit ground), and
  // leaves let light through; the shadows read as shade, not as dark red crowns (C1 review).
  return t.a * (0.42 + 0.16 * vnoise(q / 0.9));
}

// Free-standing canopy (lawns, parks, courtyards): crowns from a noise field, density in [0, 1].
float canopyF(vec2 p) { return vnoise(p / 8.0) * 0.6 + vnoise(p / 3.1 + 5.0) * 0.28 + vnoise(p / 1.1 + 2.0) * 0.12; }
vec4 canopy(vec2 p, float density, float fw) {
  if (density <= 0.0) return vec4(0.0);
  float thr = 0.78 - 0.36 * density;
  float f = canopyF(p);
  float w = detailWeight(5.0, fw);
  float cov = mix(density * 0.55, smoothstep(thr - fw / 12.0 - 0.01, thr + fw / 12.0 + 0.01, f), w);
  if (cov <= 0.0) return vec4(0.0);
  vec2 sxy = normalize(-uShadowV) * 1.2;
  float lit = clamp(0.72 + 6.0 * (canopyF(p + sxy) - f) + 2.5 * (f - thr), 0.35, 1.35);
  vec3 leaf = vec3(0.034, 0.066, 0.023) * mix(1.0, lit, w) * (1.0 + (vnoise(p / 0.6) - 0.5) * 0.4 * detailWeight(0.6, fw));
  return vec4(leaf, cov);
}
float canopyShadow(vec2 p, float density, float fw) {
  vec4 t = canopy(p - uShadowV * 7.0, density, fw);
  return t.a * 0.8;
}

// ---- roofs ----
vec3 roofCol(float h) {
  if (h < 0.30) return vec3(0.26, 0.26, 0.25);   // concrete
  if (h < 0.48) return vec3(0.15, 0.16, 0.17);   // dark membrane
  if (h < 0.62) return vec3(0.16, 0.20, 0.25);   // blue-grey steel
  if (h < 0.74) return vec3(0.27, 0.13, 0.085);  // terracotta tiles
  if (h < 0.88) return vec3(0.42, 0.42, 0.40);   // white coating
  return vec3(0.11, 0.15, 0.08);                 // green roof
}
vec3 roof(vec2 p, vec2 c, vec2 h, float seed, float fw) {
  vec3 col = roofCol(fract(seed));
  float rim = smoothstep(-0.9, -0.5, sdBox(p, c, h)) * detailWeight(0.8, fw);
  col *= 1.0 - 0.3 * rim;
  // stair and lift housings: none to two per roof, placed and sized per building
  for (int k = 0; k < 2; k++) {
    vec2 r = hash22b(vec2(seed * 91.0, float(k) * 7.0 + 1.0));
    if (r.x < 0.3 + 0.3 * float(k)) continue;
    vec2 hh = vec2(min(2.0 + 3.0 * r.y, h.x * 0.3), min(1.8 + 1.5 * r.x, h.y * 0.45));
    vec2 hc = c + (vec2(r.y, fract(r.x * 7.0)) - 0.5) * 2.0 * max(h - hh - 1.0, 0.0);
    float hb = fill(sdBox(p, hc, hh), fw);
    float hs = boxShadow(p, hc, hh, 3.0) * (1.0 - hb);
    col *= (1.0 + 0.10 * hb * detailWeight(4.0, fw)) * (1.0 - 0.5 * hs * detailWeight(3.0, fw));
  }
  col *= 1.0 + (vnoise(p / 3.0 + seed * 40.0) - 0.5) * 0.12 * detailWeight(3.0, fw);
  // big roofs carry plant: rows of units and skylights on a 9 m grid
  if (min(h.x, h.y) > 30.0) {
    vec2 g = fract((p - c) / 9.0) - 0.5;
    vec2 r = hash22b(floor((p - c) / 9.0) + seed * 13.0);
    float unit = fill(sdBox(g * 9.0, vec2(0.0), vec2(1.5 + 2.0 * r.x, 1.0 + 1.5 * r.y)), fw) * step(0.45, r.x);
    col = mix(col, r.y > 0.6 ? vec3(0.30, 0.33, 0.36) : col * 0.7, unit * detailWeight(3.0, fw));
  }
  return col;
}

// ---- the street grid (track-centred metres): the campus is cell (0, 0) ----
const float CX0 = -160.0; const float CX1 = 190.0; const float CY0 = -120.0; const float CY1 = 190.0;
float bnd(float k, float a0, float a1, float seed) {
  if (k == 0.0) return a0;
  if (k == 1.0) return a1;
  float b = k < 0.0 ? a0 + 235.0 * k : a1 + 235.0 * (k - 1.0);
  return b + (hash11(k * 3.1 + seed) - 0.5) * 80.0;
}
// cell index and its bounds along one axis
vec3 cellOf(float u, float a0, float a1, float seed) {
  float k = u < a0 ? floor((u - a0) / 235.0) : (u < a1 ? 0.0 : 1.0 + floor((u - a1) / 235.0));
  if (u < bnd(k, a0, a1, seed)) k -= 1.0;
  else if (u >= bnd(k + 1.0, a0, a1, seed)) k += 1.0;
  return vec3(k, bnd(k, a0, a1, seed), bnd(k + 1.0, a0, a1, seed));
}
// half-width of the street on boundary k: an avenue every third line
float streetHW(float k) { return mod(k, 3.0) == 0.0 ? 17.0 : 9.0; }

// One building of a block: index i of its layout; returns centre/half size, z = height.
// type: 0 towers, 1 mid-rise slabs, 2 podium + towers, 3 old low-rise, 4 park
float blockType(vec2 cell) {
  if (cell == vec2(0.0)) return -1.0;
  float h = hash12(cell * 1.31 + 0.7);
  return h < 0.36 ? 0.0 : h < 0.66 ? 1.0 : h < 0.78 ? 2.0 : h < 0.90 ? 3.0 : 4.0;
}
bool blockBuilding(int i, float type, vec2 lo, vec2 hi, vec2 cell, out vec4 b, out float z) {
  vec2 size = hi - lo;
  vec2 hh = hash22b(cell * 1.7 + 2.3);
  z = 0.0;
  b = vec4(0.0);
  if (type == 0.0) {
    // residential towers in rows facing south; row spacing from the Sun-access rule
    float H = 55.0 + 45.0 * hh.x;
    float rowSp = max(42.0, 0.9 * H);
    int rows = int(clamp(floor((size.y - 10.0) / rowSp), 1.0, 5.0));
    float L = 26.0 + 22.0 * hh.y;
    int cols = int(clamp(floor(size.x / (L + 18.0)), 1.0, 5.0));
    int r = i / 5; int c = i - r * 5;
    if (r >= rows || c >= cols) return false;
    vec2 j = hash22b(cell * 3.3 + float(i));
    float gx = size.x / float(cols);
    b = vec4(lo.x + gx * (float(c) + 0.5) + (j.x - 0.5) * 6.0, lo.y + 12.0 + rowSp * float(r) + (j.y - 0.5) * 4.0, L * 0.5, 8.0);
    z = H * (0.85 + 0.3 * j.y);
    return true;
  }
  if (type == 1.0) {
    float rowSp = 26.0 + 6.0 * hh.x;
    int rows = int(clamp(floor((size.y - 8.0) / rowSp), 1.0, 7.0));
    float L = 44.0 + 22.0 * hh.y;
    int cols = int(clamp(floor(size.x / (L + 12.0)), 1.0, 3.0));
    int r = i / 3; int c = i - r * 3;
    if (r >= rows || c >= cols) return false;
    vec2 j = hash22b(cell * 5.1 + float(i));
    float gx = size.x / float(cols);
    b = vec4(lo.x + gx * (float(c) + 0.5), lo.y + 10.0 + rowSp * float(r), L * 0.5 - j.x * 6.0, 6.5);
    z = 17.0 + 6.0 * j.y;
    return true;
  }
  if (type == 2.0) {
    if (i == 0) { b = vec4((lo + hi) * 0.5, size * 0.5 - 26.0); z = 16.0; return true; }
    if (i <= 2) {
      vec2 j = hash22b(cell * 7.7 + float(i));
      b = vec4(lo + size * vec2(i == 1 ? 0.3 : 0.7, 0.35 + 0.3 * j.x), 18.0 + 8.0 * j.y, 18.0 + 6.0 * j.x);
      z = 80.0 + 70.0 * j.y;
      return true;
    }
    return false;
  }
  if (type == 3.0) {
    // old low-rise: small houses on a tight grid (up to 5 × 5 here; finer than that merges anyway)
    int r = i / 5; int c = i - r * 5;
    vec2 g = size / 5.0;
    vec2 j = hash22b(cell * 9.1 + float(i));
    if (j.x < 0.12) return false;
    vec2 jj = hash22b(cell * 4.3 + float(i) * 1.9);
    b = vec4(lo + g * (vec2(float(c), float(r)) + 0.5 + (jj - 0.5) * 0.18), g * vec2(0.30 + 0.14 * j.y, 0.24 + 0.12 * jj.x));
    z = 7.0 + 8.0 * j.y;
    return true;
  }
  return false;
}
// How many layout slots a block has (the loops stop there).
int blockSlots(float type, vec2 lo, vec2 hi, vec2 cell) {
  vec2 size = hi - lo;
  vec2 hh = hash22b(cell * 1.7 + 2.3);
  if (type == 0.0) { float H = 55.0 + 45.0 * hh.x; return 5 * int(clamp(floor((size.y - 10.0) / max(42.0, 0.9 * H)), 1.0, 5.0)); }
  if (type == 1.0) return 3 * int(clamp(floor((size.y - 8.0) / (26.0 + 6.0 * hh.x)), 1.0, 7.0));
  if (type == 2.0) return 3;
  if (type == 3.0) return 25;
  return 0;
}
// Average roof/ground mix of a block type (what its buildings merge into below ~1.5 px).
vec3 blockMean(float type) {
  if (type == 0.0) return vec3(0.075, 0.095, 0.055);
  if (type == 1.0) return vec3(0.10, 0.11, 0.075);
  if (type == 2.0) return vec3(0.16, 0.16, 0.15);
  if (type == 3.0) return vec3(0.14, 0.12, 0.10);
  return vec3(0.05, 0.09, 0.035);
}

// The campus (cell 0, 0): buildings relative to the track centre.
const int NB = 9;
vec4 campusBuilding(int i, out float z) {
  if (i == 0) { z = 18.0; return vec4(0.0, 82.0, 66.0, 9.0); }
  if (i == 1) { z = 18.0; return vec4(0.0, 116.0, 66.0, 9.0); }
  if (i == 2) { z = 15.0; return vec4(0.0, 150.0, 56.0, 8.0); }
  if (i == 3) { z = 15.0; return vec4(-72.0, 116.0, 4.5, 38.0); }
  if (i == 4) { z = 15.0; return vec4(72.0, 116.0, 4.5, 38.0); }
  if (i == 5) { z = 14.0; return vec4(-118.0, 10.0, 22.0, 18.0); }
  if (i == 6) { z = 9.0; return vec4(0.0, 56.0, 30.0, 5.0); }
  if (i == 7) { z = 22.0; return vec4(140.0, 125.0, 14.0, 36.0); }
  z = 12.0; return vec4(-125.0, 100.0, 18.0, 28.0);
}
vec3 campus(vec2 q, vec2 lo, vec2 hi, float fw, inout float vis) {
  // paving with 0.6 m joints
  vec3 col = vec3(0.23, 0.225, 0.21) * (1.0 + octave(q, 7.0, 0.14, fw) + octave(q, 1.3, 0.08, fw));
  float joint = max(lineMask(fract(q.x / 0.6) - 0.5, 0.48, fw / 0.6), lineMask(fract(q.y / 0.6) - 0.5, 0.48, fw / 0.6));
  col *= 1.0 - 0.15 * (1.0 - joint) * detailWeight(0.6, fw);
  // lawns everywhere but the paved yards: around each building, the forecourt of the teaching
  // blocks, the apron round the stadium, and a grid of paths
  float paved = fill(sdBox(q, vec2(0.0, 116.0), vec2(80.0, 50.0)) - 2.0, fw) * (1.0 - fill(sdBox(q, vec2(0.0, 99.0), vec2(60.0, 6.5)), fw) - fill(sdBox(q, vec2(0.0, 133.0), vec2(60.0, 6.5)), fw));
  paved = max(paved, fill(stadiumD(q + uTrackC) - 15.0, fw));
  paved = max(paved, fill(sdBox(q, vec2(-118.0, 10.0), vec2(30.0, 26.0)), fw));
  paved = max(paved, fill(sdBox(q, vec2(-118.0, 100.0), vec2(26.0, 36.0)), fw));
  paved = max(paved, fill(sdBox(q, vec2(140.0, 125.0), vec2(22.0, 44.0)), fw));
  paved = max(paved, max(paint(q.x - 30.0, 2.5, fw), paint(q.y + 85.0, 3.0, fw)));
  paved = max(paved, paint(q.y - 175.0, 4.0, fw));
  float lawn = clamp(1.0 - paved, 0.0, 1.0);
  vec3 grass = vec3(0.060, 0.105, 0.035) * (1.0 + octave(q, 2.0, 0.2, fw) + octave(q, 0.3, 0.15, fw));
  col = mix(col, grass, lawn);
  // basketball courts: 3 × 2, blue with white lines, green surround
  vec2 bc = q - vec2(118.0, -44.0);
  if (abs(bc.x) < 50.0 && abs(bc.y) < 36.0) {
    col = vec3(0.04, 0.10, 0.06);
    vec2 cell = vec2(floor((bc.x + 48.0) / 32.0), floor((bc.y + 34.0) / 34.0));
    vec2 cc = vec2(-48.0 + 16.0 + 32.0 * cell.x, -34.0 + 17.0 + 34.0 * cell.y);
    if (cell.x >= 0.0 && cell.x <= 2.0 && cell.y >= 0.0 && cell.y <= 1.0) {
      vec2 l = bc - cc;
      float court = fill(sdBox(l, vec2(0.0), vec2(7.5, 14.0)), fw);
      col = mix(col, vec3(0.05, 0.10, 0.22), court);
      float ln = max(paint(sdBox(l, vec2(0.0), vec2(7.5, 14.0)), 0.025, fw), paint(l.y, 0.025, fw) * step(abs(l.x), 7.5));
      ln = max(ln, paint(length(l) - 1.8, 0.025, fw));
      ln = max(ln, paint(length(vec2(l.x, abs(l.y) - 12.4)) - 6.75, 0.025, fw) * step(abs(l.y), 14.0) * step(-abs(l.y) + 12.4, 0.0));
      col = mix(col, vec3(0.7), ln);
    }
  }
  // stand roof on the north straight
  float st = fill(sdBox(q, vec2(0.0, 48.0), vec2(28.0, 3.5)), fw);
  col = mix(col, vec3(0.50, 0.51, 0.51), st);
  vis = min(vis, 1.0 - boxShadow(q, vec2(0.0, 48.0), vec2(28.0, 3.5), 8.0) * (1.0 - st));
  // trees in the lawns and along the wall
  vec2 bq = q - vec2(118.0, -44.0);
  float dens = lawn * 0.38 * (1.0 - fill(sdBox(bq, vec2(0.0), vec2(52.0, 38.0)), fw));
  vec4 t = canopy(q + uTrackC, dens, fw);
  vis = min(vis, 1.0 - canopyShadow(q + uTrackC, dens, fw) * (1.0 - t.a));
  col = mix(col, t.rgb, t.a);
  for (int i = 0; i < NB; i++) {
    float z;
    vec4 b = campusBuilding(i, z);
    float r = fill(sdBox(q, b.xy, b.zw), fw);
    if (r > 0.0) { col = mix(col, roof(q, b.xy, b.zw, 0.13 + float(i) * 0.71, fw), r); vis = mix(vis, 1.0, r); }
    vis = min(vis, 1.0 - boxShadow(q, b.xy, b.zw, z) * (1.0 - r));
  }
  return col;
}

// Shadow cast into q by the buildings of a neighbouring cell.
float cellShadow(vec2 q, vec2 cell, vec2 lo, vec2 hi) {
  float type = blockType(cell);
  if (type < 0.0 || type == 4.0) return 0.0;
  float s = 0.0;
  int n = blockSlots(type, lo, hi, cell);
  for (int i = 0; i < 25; i++) {
    if (i >= n) break;
    vec4 b; float z;
    if (!blockBuilding(i, type, lo, hi, cell, b, z)) continue;
    s = max(s, boxShadow(q, b.xy, b.zw, z));
    if (s > 0.0) break;
  }
  return s;
}

// How much of the town shows at q (0: only the far field). The built-up area thins out a few km
// away, and once the streets are narrower than ~1.5 px the whole town merges into the far field
// (the region's own look, which the regional imagery replaces): no per-block cut, no square seam.
float gTownW;
// How built-up the real place is (0 … 1), from the Sentinel-2 imagery itself (set by main): the
// schematic streets only go where the satellite sees town, never over the real hills and woods.
float gUrban = 1.0;
float townWeight(vec2 q, float fw) {
  float urban = 1.0 - smoothstep(3500.0, 9000.0, length(q) + (vnoise(q / 2500.0) - 0.5) * 5000.0);
  return urban * gUrban * detailWeight(25.0, fw);
}

// The city around the campus. q: track-centred metres.
vec3 city(vec2 q, float fw, inout float vis) {
  vec3 cx = cellOf(q.x, CX0, CX1, 1.0);
  vec3 cy = cellOf(q.y, CY0, CY1, 7.0);
  vec2 cell = vec2(cx.x, cy.x);
  // distances to the four streets around this cell
  float hwW = streetHW(cx.x), hwE = streetHW(cx.x + 1.0), hwS = streetHW(cy.x + 3.0), hwN = streetHW(cy.x + 4.0);
  float dW = q.x - cx.y, dE = cx.z - q.x, dS = q.y - cy.y, dN = cy.z - q.y;
  float dx = min(dW - hwW, dE - hwE), dy = min(dS - hwS, dN - hwN);
  // ---- streets: asphalt, lane dashes, a double yellow line, kerbside trees ----
  if (min(dx, dy) < 0.0) {
    bool alongY = dx < dy;  // the street runs north-south
    float across = alongY ? (dW - hwW < dE - hwE ? dW : -dE) : (dS - hwS < dN - hwN ? dS : -dN);
    float hw = alongY ? (dW - hwW < dE - hwE ? hwW : hwE) : (dS - hwS < dN - hwN ? hwS : hwN);
    float along = alongY ? q.y : q.x;
    vec3 col = vec3(0.050, 0.051, 0.055) * (1.0 + octave(q, 4.0, 0.12, fw) + octave(q, 0.7, 0.1, fw));
    float lanes = floor((hw - 3.5) / 3.5);
    float dash = step(fract(along / 9.0), 0.5);
    for (int k = 1; k <= 3; k++) {
      if (float(k) >= lanes) break;
      col = mix(col, vec3(0.55), paint(abs(across) - 3.5 * float(k), 0.075, fw) * dash);
    }
    col = mix(col, vec3(0.50, 0.38, 0.05), max(paint(across - 0.15, 0.06, fw), paint(across + 0.15, 0.06, fw)));
    // pavements (the outer 3.5 m) and a row of camphor trees on them
    float pave = smoothstep(hw - 3.6, hw - 3.4, abs(across));
    col = mix(col, vec3(0.20, 0.19, 0.18) * (1.0 + octave(q, 1.0, 0.1, fw)), pave);
    float k = floor(along / 8.0 + 0.5) * 8.0;
    float side = sign(across);
    vec2 tc = vec2(along - k, abs(across) - (hw - 1.6));
    vec4 t = crown(tc, 3.2 + 0.8 * hash11(k + side), hash11(k * 1.7 + side), fw);
    vec4 ts = crown(tc - (alongY ? uShadowV.yx * vec2(1.0, side) : uShadowV * vec2(1.0, side)) * 7.0, 3.2 + 0.8 * hash11(k + side), hash11(k * 1.7 + side), fw);
    vis = min(vis, 1.0 - 0.7 * ts.a * (1.0 - t.a));
    col = mix(col, t.rgb, t.a);
    return col;
  }
  vec2 lo = vec2(cx.y + hwW, cy.y + hwS);
  vec2 hi = vec2(cx.z - hwE, cy.z - hwN);
  float type = blockType(cell);
  // ---- the block's ground: lawns and paths of a residential compound, or a park ----
  vec3 col = vec3(0.065, 0.10, 0.040) * (1.0 + octave(q, 6.0, 0.25, fw) + octave(q, 1.5, 0.18, fw));
  // a paved strip along the kerb and an internal road, lawns elsewhere
  float path = max(fill(min(dx, dy) - 6.0, fw), paint(q.y - (lo.y + hi.y) * 0.5 - 3.0, 3.0, fw) * step(1.5, type) * step(type, 3.5));
  col = mix(col, vec3(0.20, 0.195, 0.18) * (1.0 + octave(q, 2.0, 0.1, fw)), path);
  if (type == 2.0) col = vec3(0.20, 0.195, 0.18) * (1.0 + octave(q, 3.0, 0.1, fw));
  if (type == 4.0) {
    // a park: a pond with a stone edge
    vec2 pc = (lo + hi) * 0.5 + (hash22b(cell) - 0.5) * 40.0;
    float pd = length((q - pc) / vec2(1.6, 1.0)) - 32.0 + (vnoise(q / 14.0) - 0.5) * 16.0;
    col = mix(col, vec3(0.02, 0.04, 0.045), fill(pd, fw));
    col = mix(col, vec3(0.22, 0.21, 0.19), paint(pd, 1.0, fw));
  }
  // trees between the buildings
  float dens = type == 4.0 ? 0.85 : type == 2.0 ? 0.1 : type == 3.0 ? 0.25 : 0.6;
  vec4 t = canopy(q + uTrackC, dens * (1.0 - path), fw);
  col = mix(col, t.rgb, t.a);
  vis = min(vis, 1.0 - canopyShadow(q + uTrackC, dens * (1.0 - path), fw) * (1.0 - t.a));
  // buildings and their shadows (this block, and the blocks to the east and south whose long
  // shadows reach across the street)
  vec3 built = col;
  float bvis = vis;
  int nSlots = blockSlots(type, lo, hi, cell);
  for (int i = 0; i < 25; i++) {
    if (i >= nSlots) break;
    vec4 b; float z;
    if (!blockBuilding(i, type, lo, hi, cell, b, z)) continue;
    float r = fill(sdBox(q, b.xy, b.zw), fw);
    // old low-rise: grey tiles and some terracotta; towers and slabs: the full palette
    float rs = hash12(cell + float(i) * 0.37);
    if (type == 3.0) rs = rs < 0.6 ? 0.42 + 0.02 * rs : rs < 0.8 ? 0.70 : 0.2;
    if (type == 2.0 && i == 0) rs = 0.05 + 0.4 * hash12(cell * 2.9);
    if (r > 0.0) { built = mix(built, roof(q, b.xy, b.zw, rs, fw), r); bvis = mix(bvis, 1.0, r); }
    bvis = min(bvis, 1.0 - boxShadow(q, b.xy, b.zw, z) * (1.0 - r));
  }
  vec3 ex = cellOf(cx.z + 1.0, CX0, CX1, 1.0);
  vec3 sy = cellOf(cy.y - 1.0, CY0, CY1, 7.0);
  vec2 eCell = vec2(ex.x, cy.x), sCell = vec2(cx.x, sy.x);
  // (the tallest towers are 150 m: their shadows reach 65 m west and 122 m north)
  float nb = 0.0;
  if (dE < 65.0 + 2.0 * hwE) nb = cellShadow(q, eCell, vec2(ex.y + streetHW(ex.x), lo.y), vec2(ex.z - streetHW(ex.x + 1.0), hi.y));
  if (nb < 1.0 && dS < 125.0 + 2.0 * hwS) nb = max(nb, cellShadow(q, sCell, vec2(lo.x, sy.y + streetHW(sy.x + 3.0)), vec2(hi.x, sy.z - streetHW(sy.x + 4.0))));
  bvis = min(bvis, 1.0 - nb);
  // below ~1.5 px per building the block merges into its average look
  float w = detailWeight(type == 3.0 ? 12.0 : 30.0, fw);
  vis = mix(mix(1.0, 0.75, step(0.5, type) * step(type, 2.5)), bvis, w);
  return mix(blockMean(type), built, w);
}

// The ground's albedo and sun visibility at p (metres from the person).
vec3 fieldAlbedo(vec2 p, float fw, out float vis) {
  vis = 1.0;
  float d = stadiumD(p);
  vec2 q = p - uTrackC;
  vec3 col;
  gTownW = 1.0;
  if (d < 0.0) {
    float stripe = sign(sin(3.14159 * (q.x / 5.0))) * detailWeight(5.0, fw);
    col = turf(p, fw, stripe);
    col = mix(col, vec3(0.72, 0.72, 0.70), pitchLines(p, fw));
  } else if (d < ${(TRACK.lanes * TRACK.lane + 0.6).toFixed(2)}) {
    col = trackSurface(p, fw, d);
    float lane = d / ${TRACK.lane.toFixed(2)};
    float ld = (fract(lane + 0.5) - 0.5) * ${TRACK.lane.toFixed(2)};
    float lines = paint(ld, 0.025, fw) * step(d, ${(TRACK.lanes * TRACK.lane + 0.05).toFixed(2)});
    // finish line across the lanes at the east end of the south straight
    lines = max(lines, paint(q.x - ${TRACK.halfStraight.toFixed(3)}, 0.025, fw) * step(q.y, 0.0));
    col = mix(col, vec3(0.72, 0.71, 0.68), lines);
  } else {
    vec3 cx = cellOf(q.x, CX0, CX1, 1.0);
    vec3 cy = cellOf(q.y, CY0, CY1, 7.0);
    bool onCampus = cx.x == 0.0 && cy.x == 0.0 && q.x > CX0 + streetHW(0.0) && q.x < CX1 - streetHW(1.0) && q.y > CY0 + streetHW(3.0) && q.y < CY1 - streetHW(4.0);
    // the campus is always there; the streets around it only where the imagery sees town
    // the campus edge is a belt of planting that blends into the real ground over ~35 m
    float de = min(min(q.x - CX0 - streetHW(0.0), CX1 - streetHW(1.0) - q.x), min(q.y - CY0 - streetHW(3.0), CY1 - streetHW(4.0) - q.y));
    gTownW = onCampus ? detailWeight(25.0, fw) * smoothstep(0.0, 35.0, de) : townWeight(q, fw);
    if (gTownW <= 0.0) return vec3(-1.0);
    if (onCampus) {
      if (d < 13.0) {
        col = d < 10.6 ? vec3(0.16, 0.16, 0.17) : vec3(0.23, 0.225, 0.21);
      } else {
        col = campus(q, vec2(CX0 + streetHW(0.0), CY0 + streetHW(3.0)), vec2(CX1 - streetHW(1.0), CY1 - streetHW(4.0)), fw, vis);
      }
    } else {
      col = city(q, fw, vis);
    }
  }
  vec4 t = ringTrees(q, fw);
  col = mix(col, t.rgb, t.a);
  vis = mix(min(vis, 1.0 - ringShadow(q, fw)), 1.0, t.a);
  return col;
}
`

const FIELD_FRAG = /* glsl */ `
${FRAG_HEAD}
${EARTH_GLSL}
${FIELD_GLSL}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform vec2 uTileOffM;
uniform float uUnitM;
uniform float uRings;
uniform float uEarthRadiusM;
uniform float uInvU;
// The far field: the same surface function as the Earth sphere (NASA imagery, Sentinel-2 at
// 10–40 m around the field, procedural octaves on top), at the point's exact plane coordinates.
vec3 farField(vec2 pM, float fw) {
  vec2 g = pM + uPersonM;
  vec3 dir = normalize(uHome * uEarthRadiusM + uHomeEast * g.x + uHomeNorth * g.y);
  return groundAlbedo(earthAlbedoEnu(dir, g), groundDetail(pM, fw));
}
// Built-up and wooded fractions from the 10 m imagery, read ~160 m coarse (smooth masks): grey
// and bright is town; green is vegetation; dark (water, shade) is neither.
float gVeg = 0.0;
float urbanMask(vec2 g) {
  gVeg = 0.0;
  if (uRegionalMix <= 0.0) return 0.0;
  vec2 uv = g / ${(2 * 10240).toFixed(1)} + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
  vec3 c = textureLod(uS2a, uv, 4.0).rgb;
  float lum = dot(c, vec3(0.3, 0.6, 0.1));
  float veg = smoothstep(0.002, 0.012, c.g - 0.5 * (c.r + c.b));
  gVeg = uRegionalMix * smoothstep(0.0008, 0.005, c.g - 0.5 * (c.r + c.b)) * smoothstep(0.004, 0.011, lum);
  return uRegionalMix * smoothstep(0.035, 0.08, lum) * (1.0 - veg);
}
// The far field with tree crowns where the imagery is wooded: crowns and the shaded gaps between
// them are a pattern of relative brightness whose mean is 1, laid on the imagery's own colour,
// so the woods are sharp up close and merge exactly into the satellite picture as the crowns
// drop under ~1.5 px.
vec3 farDetailed(vec2 pM, float fw) {
  vec3 far = farField(pM, fw);
  float dens = 0.9 * gVeg;
  if (dens <= 0.01) return far;
  vec4 t = canopy(pM, dens, fw);
  float sh = canopyShadow(pM, dens, fw);
  const vec3 LEAF = vec3(0.034, 0.066, 0.023);
  float crown = dot(t.rgb, vec3(0.3, 0.6, 0.1)) / max(dot(LEAF, vec3(0.3, 0.6, 0.1)), 1e-6);
  float gap = 0.62 * (1.0 - 0.6 * sh);
  float m = t.a * crown + (1.0 - t.a) * gap;
  // expected value of m for this density (canopy coverage at full detail ~ dens · 0.55)
  float c = dens * 0.55;
  float e = c + (1.0 - c) * 0.62 * (1.0 - 0.6 * 0.8 * c); // exact once merged (crown = 1, cover = c)
  return far * m / e;
}
void main() {
  ${FRAG_START}
  vec2 pM = uTileOffM + vObjPos.xy * uUnitM;
  float fw = max(length(fwidth(pM)), 1e-9);
  float r = length(pM);
  float vis;
  gUrban = urbanMask(pM + uPersonM);
  vec3 albedo = fieldAlbedo(pM, fw, vis);
  if (albedo.r < 0.0) { albedo = farDetailed(pM, fw); vis = 1.0; }
  else {
    // Seen from a few hundred metres up, the procedural campus takes on the regional imagery's
    // muted tone (darker, less saturated) so it sits in the photograph instead of on it (C1 review:
    // "a sticker"). Smooth in s; the track and pitch stay readable.
    float kz = smoothstep(2.2, 3.3, -log(max(uInvU, 1e-30)) / log(10.0));
    float lz = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
    albedo = mix(albedo, vec3(lz) * vec3(0.96, 1.0, 0.9), 0.4 * kz) * (1.0 - 0.32 * kz);
    if (gTownW < 1.0) { albedo = mix(farDetailed(pM, fw), albedo, gTownW); vis = mix(1.0, vis, gTownW); }
  }
  float ao = 1.0;
  if (uHasMaps > 0.5) {
    vec2 uv = (pM - uGroundRect.xz) / (uGroundRect.yw - uGroundRect.xz);
    if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
      vec4 L = texture2D(tGround, vec2(uv.x, 1.0 - uv.y)); // rows run north to south
      vec2 uh = (pM - uHandRect.xz) / (uHandRect.yw - uHandRect.xz);
      if (all(greaterThan(uh, vec2(0.0))) && all(lessThan(uh, vec2(1.0)))) {
        // the finer map around the hand, blended in over its outer 10 %
        vec4 H = texture2D(tGroundHand, vec2(uh.x, 1.0 - uh.y));
        vec2 e = min(uh, 1.0 - uh);
        L = mix(L, H, smoothstep(0.0, 0.1, min(e.x, e.y)));
      }
      // the map's own edge fades out (its content is sunlit, unoccluded grass there anyway)
      vec2 eg = min(uv, 1.0 - uv) * (uGroundRect.yw - uGroundRect.xz);
      float wg = smoothstep(0.0, 0.08, min(eg.x, eg.y));
      vis *= mix(1.0, L.r, wg);
      ao = mix(1.0, L.g, wg);
    }
  }
  // ambient: the hand's 0.16 near the field, the planet's 0.025 from a few km out (spatial, not by scale)
  float amb = mix(${AMBIENT.toFixed(2)}, 0.025, smoothstep(2000.0, 20000.0, r));
  vec3 n = normalize(vViewNormal);
  float diff = max(0.0, (dot(n, uSunDir) + 0.02) / 1.02);
  vec3 col = albedo * (amb * ao + (1.0 - amb) * diff * vis);
  // One Sun, one exposure: near the student the field is lit like the student (gain 1); seen from
  // a few km up the eye adapts to the Earth's exposure (eiSurfaceLight's EI_SUN_E), so the patch
  // and the sphere agree at their handover. A uniform exposure over the frame, smooth in s.
  float sNow = -log(max(uInvU, 1e-30)) / log(10.0);
  col *= mix(1.0, EI_SUN_E, smoothstep(2.6, 4.2, sNow));
  // decade rings around the person: 1 m … 10 km (the spike's measuring aid; off unless rings:1)
  float ring = 0.0;
  for (int i = 0; i < 5; i++) {
    float rr = pow(10.0, float(i));
    float a = (1.0 - smoothstep(0.5, 1.3, abs(r - rr) / fw)) * smoothstep(6.0, 14.0, rr / fw);
    ring = max(ring, a);
  }
  col = mix(col, vec3(0.92, 0.88, 0.8), 0.7 * ring * uRings);
  // the air between the eye and the ground (same shell as the Earth sphere)
  col = eiAerial(col, vViewPos, uSunDir, EI_SUN_E);
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
}
`

export function humanGroundVisual(rings: RingsFlag, invU: { value: number }): VisualFactory {
  return (draw: FrameDraw, ctx: VisualContext) => {
    const node = getNode(ctx.graph, draw.id)
    const person = getNode(ctx.graph, 'person')
    const half = draw.tile ? draw.tile.half : node.radiusM / node.unitM / Math.SQRT2
    const centre = draw.tile ? draw.tile.centre : [0, 0, 0]
    const off = new Vector2((centre[0] - person.offset[0]) * node.unitM, (centre[1] - person.offset[1]) * node.unitM)
    const assets = humanAssets()
    const tG = assets?.texture['ground_light.webp'] ?? null
    const tH = assets?.texture['groundhand_light.webp'] ?? null
    const [gx0, gx1, gy0, gy1] = PERSON_LAYOUT.groundRect
    const [hx0, hx1, hy0, hy1] = PERSON_LAYOUT.groundHandRect
    const m = worldMaterial({
      vertexShader: LIT_VERT,
      fragmentShader: FIELD_FRAG,
      uniforms: {
        ...earthFrameUniforms(ctx.graph),
        uTileOffM: { value: off },
        uUnitM: { value: node.unitM },
        uRings: rings,
        uInvU: invU,
        uEarthRadiusM: { value: R_EARTH_M },
        uTrackC: { value: new Vector2(...TRACK_CENTRE) },
        uShadowV: { value: new Vector2(...SHADOW_PER_M) },
        tGround: { value: tG },
        tGroundHand: { value: tH },
        uGroundRect: { value: new Vector4(gx0, gx1, gy0, gy1) },
        uHandRect: { value: new Vector4(hx0, hx1, hy0, hy1) },
        uHasMaps: { value: tG && tH ? 1 : 0 },
      },
    })
    const Rn = node.tileSphereM ? node.tileSphereM / node.unitM : 0
    const geom = Rn ? sphereTileGeometry(centre[0], centre[1], centre[2], half, Rn) : flatTile(half)
    const mesh = new Mesh(geom, m)
    return { object: mesh, dispose: () => (m.dispose(), Rn ? geom.dispose() : undefined) }
  }
}
