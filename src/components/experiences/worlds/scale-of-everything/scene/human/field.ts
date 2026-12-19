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
// Coverage of a line of half-width w: drawn at its true width while resolved, its area fraction once it is thinner than a pixel.
float paint(float d, float w, float fw) { float cov = clamp(2.0 * w / max(fw, 1e-9), 0.0, 1.0); return mix(cov * step(abs(d), fw), lineMask(d, w, fw), smoothstep(1.0, 3.0, 2.0 * w / fw)); }
vec2 hash22b(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
// Is p in the shadow of an axis-aligned box (centre c, half size h, height z)? Swept along the Sun.
float boxShadow(vec2 p, vec2 c, vec2 h, float z) {
  vec2 v = uShadowV * z;
  // p - t v inside the box for some t in [0, 1]
  vec2 lo = (p - c - h);
  vec2 hi = (p - c + h);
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

// ---- artificial turf: rows of tufts, blades, black rubber infill ----
vec3 turf(vec2 p, float fw, float stripe) {
  vec3 base = vec3(0.050, 0.120, 0.026) * (1.0 + 0.06 * stripe);
  // tuft rows every 19 mm (stitching), tufts every ~9 mm along the row
  float rowW = detailWeight(0.019, fw);
  float rows = (smoothstep(0.25, 0.5, abs(fract(p.y / 0.019) - 0.5)) - 0.5) * 0.10 * rowW;
  // blades: a few per 6 mm cell, thin strokes leaning every way
  float bw = detailWeight(0.0012, fw);
  float blade = 0.0;
  float infill = 0.0;
  if (bw > 0.0) {
    vec2 g = floor(p / 0.006);
    float best = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = g + vec2(float(i), float(j));
      for (int k = 0; k < 2; k++) {
        vec2 h = hash22b(c * 1.37 + float(k) * 7.1);
        vec2 o = (c + h) * 0.006;
        float ang = h.x * 6.2831 + h.y;
        vec2 dir = vec2(cos(ang), sin(ang));
        vec2 q = p - o;
        float t = clamp(dot(q, dir), 0.0, 0.011 * (0.6 + 0.4 * h.y));
        float dd = length(q - dir * t);
        float w = 0.00065 * (1.0 - 0.6 * t / 0.011);
        float m = 1.0 - smoothstep(w * 0.6, w, dd);
        // the blade is lighter toward its tip and on its upper face
        best = max(best, m * (0.75 + 0.5 * t / 0.011));
      }
    }
    blade = best;
    // rubber crumb between blades (≈1.5 mm granules), dark
    vec2 h2 = hash22b(floor(p / 0.0016));
    infill = (1.0 - blade) * step(0.35, h2.x);
  }
  // mean-preserving: the average of (blades, crumb, gaps) is the base colour
  vec3 bladeCol = base * (1.25 + 0.3 * (blade - 0.75));
  vec3 crumb = vec3(0.025, 0.025, 0.024);
  vec3 gap = base * 0.75;
  vec3 detail = blade > 0.0 ? bladeCol : (infill > 0.5 ? crumb : gap);
  float mixW = bw * 0.9;
  vec3 col = mix(base, detail, mixW);
  // keep the mean: re-centre by the expected average of the detail mix (empirical ~0.96 of base)
  col *= mix(1.0, 1.0 / 0.96, mixW);
  return col * (1.0 + rows);
}

// ---- polyurethane track: red with EPDM granules ----
vec3 trackSurface(vec2 p, float fw) {
  vec3 base = vec3(0.36, 0.055, 0.032);
  float gw = detailWeight(0.0025, fw);
  vec2 h = hash22b(floor(p / 0.0022));
  float sp = (h.x - 0.5) * 0.35 + (step(0.93, h.y) * -0.6) + (step(0.97, h.x) * 0.5);
  float mw = detailWeight(0.3, fw);
  float wear = (vnoise(p / 0.3) - 0.5) * 0.10 * mw + (vnoise(p / 4.0) - 0.5) * 0.08 * detailWeight(4.0, fw);
  return base * (1.0 + sp * gw * 0.8 + wear);
}

float stadiumD(vec2 p) {
  vec2 q = p - uTrackC;
  q.x = max(abs(q.x) - ${TRACK.halfStraight.toFixed(3)}, 0.0);
  return length(q) - ${TRACK.radius.toFixed(2)};
}

// pitch markings (football, 100 × 64 m) — line half-width 6 cm
float pitchLines(vec2 p, float fw) {
  vec2 q = p - uTrackC;
  float w = 0.06;
  float m = 0.0;
  m = max(m, paint(sdBox(q, vec2(0.0), vec2(50.0, 32.0)), w, fw));
  m = max(m, paint(q.x, w, fw) * step(abs(q.y), 32.0));
  m = max(m, paint(length(q) - 9.15, w, fw));
  for (int s = -1; s <= 1; s += 2) {
    float sx = float(s);
    m = max(m, paint(sdBox(q, vec2(sx * (50.0 - 8.25), 0.0), vec2(8.25, 20.16)), w, fw) * step(0.0, sx * q.x - 41.0 + 0.2));
    m = max(m, paint(sdBox(q, vec2(sx * (50.0 - 2.75), 0.0), vec2(2.75, 9.16)), w, fw) * step(0.0, sx * q.x - 47.0 + 0.2));
    m = max(m, fill(length(q - vec2(sx * 39.0, 0.0)) - 0.11, fw));
  }
  return m;
}

// ---- the campus and the city around it ----

vec3 roof(vec2 p, vec2 c, vec2 h, float tone, float fw) {
  float rim = smoothstep(-0.9, -0.6, sdBox(p, c, h));
  vec3 col = vec3(0.30, 0.30, 0.29) * tone * (1.0 - 0.25 * rim);
  // rooftop plant and skylights, merging by size
  vec2 g = floor((p - c) / 6.0);
  vec2 r = hash22b(g + c);
  float box = fill(sdBox(fract((p - c) / 6.0) * 6.0, vec2(3.0), vec2(1.0 + r.x, 0.8 + r.y)), fw) * step(0.6, r.x);
  col *= 1.0 - 0.25 * box * detailWeight(2.0, fw);
  return col;
}

// Campus buildings: centre, half size, height (m), relative to the track centre.
const int NB = 9;
vec4 building(int i, out float z) {
  // xy centre, zw half size
  if (i == 0) { z = 18.0; return vec4(0.0, 78.0, 70.0, 9.0); }
  if (i == 1) { z = 18.0; return vec4(0.0, 112.0, 70.0, 9.0); }
  if (i == 2) { z = 15.0; return vec4(0.0, 146.0, 60.0, 8.0); }
  if (i == 3) { z = 15.0; return vec4(-74.0, 112.0, 4.0, 40.0); }
  if (i == 4) { z = 15.0; return vec4(74.0, 112.0, 4.0, 40.0); }
  if (i == 5) { z = 14.0; return vec4(-118.0, 5.0, 26.0, 20.0); }
  if (i == 6) { z = 9.0; return vec4(0.0, 52.0, 32.0, 5.0); }
  if (i == 7) { z = 22.0; return vec4(140.0, 120.0, 14.0, 40.0); }
  z = 12.0; return vec4(-130.0, 95.0, 20.0, 30.0);
}

vec3 campus(vec2 p, float fw, out float shade) {
  vec2 q = p - uTrackC;
  shade = 1.0;
  // paving with 0.6 m joints
  vec3 col = vec3(0.24, 0.235, 0.22) * (1.0 + (vnoise(q / 7.0) - 0.5) * 0.12 * detailWeight(7.0, fw));
  float joint = max(lineMask(fract(q.x / 0.6) - 0.5, 0.48, fw / 0.6), lineMask(fract(q.y / 0.6) - 0.5, 0.48, fw / 0.6));
  col *= 1.0 - 0.18 * (1.0 - joint) * detailWeight(0.6, fw);
  // lawns
  float lawn = fill(sdBox(q, vec2(0.0, 95.0), vec2(66.0, 8.0)), fw) + fill(sdBox(q, vec2(0.0, 129.0), vec2(66.0, 8.0)), fw)
             + fill(sdBox(q, vec2(-118.0, 60.0), vec2(26.0, 25.0)), fw);
  col = mix(col, vec3(0.06, 0.11, 0.035) * (1.0 + (vnoise(q / 2.0) - 0.5) * 0.2 * detailWeight(2.0, fw)), clamp(lawn, 0.0, 1.0));
  // basketball courts: 3 × 2, blue with white lines, green surround
  vec2 bc = q - vec2(115.0, -40.0);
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
  // buildings (roofs) and their shadows
  for (int i = 0; i < NB; i++) {
    float z;
    vec4 b = building(i, z);
    float r = fill(sdBox(q, b.xy, b.zw), fw);
    if (r > 0.0) col = mix(col, roof(q, b.xy, b.zw, 0.9 + 0.2 * fract(float(i) * 0.37), fw), r);
    else if (boxShadow(q, b.xy, b.zw, z) > 0.5) shade = min(shade, 0.0);
  }
  // stand roof on the north straight
  float st = fill(sdBox(q, vec2(0.0, 46.0), vec2(28.0, 3.5)), fw);
  col = mix(col, vec3(0.55, 0.56, 0.56), st);
  return col;
}

// trees: canopies on rings and rows, with their shadows (canopy ~9 m up)
float canopy(vec2 p, vec2 c, float r) { return length(p - c) - r; }
vec4 trees(vec2 p, float fw) {
  // returns rgb (canopy colour) and a = coverage; shadow handled by the caller via treeShadow
  vec2 q = p - uTrackC;
  float d = stadiumD(p);
  vec4 o = vec4(0.0);
  // a ring of plane trees 16 m outside the kerb, every 9 m
  if (abs(d - 16.0) < 6.0) {
    vec2 qq = q; qq.x = max(abs(qq.x) - ${TRACK.halfStraight.toFixed(3)}, 0.0) * sign(qq.x);
    float ang = atan(qq.y, qq.x);
    float per = 2.0 * 3.14159 * 52.5;
    float s = abs(q.x) <= ${TRACK.halfStraight.toFixed(3)} ? q.x : (sign(q.x) * ${TRACK.halfStraight.toFixed(3)} + ang * 52.5);
    float k = floor(s / 9.0 + 0.5) * 9.0;
    vec2 h = hash22b(vec2(k, sign(q.y)));
    float r = 3.6 + 1.2 * h.x;
    float rd = abs(d - 16.0);
    float dist = length(vec2(s - k, rd));
    float cov = fill(dist - r, fw);
    vec3 leaf = vec3(0.035, 0.07, 0.025) * (0.85 + 0.3 * h.y);
    // leafy texture and a lit side toward the Sun
    leaf *= 1.0 + (vnoise(p / 0.6) - 0.5) * 0.35 * detailWeight(0.6, fw);
    o = vec4(leaf, cov);
  }
  return o;
}
float treeShadow(vec2 p) {
  // the same ring, its canopies shifted by the shadow of a 9 m crown
  vec2 ps = p - uShadowV * 9.0;
  vec2 q = ps - uTrackC;
  float d = stadiumD(ps);
  if (abs(d - 16.0) > 6.0) return 0.0;
  vec2 qq = q; qq.x = max(abs(qq.x) - ${TRACK.halfStraight.toFixed(3)}, 0.0) * sign(qq.x);
  float ang = atan(qq.y, qq.x);
  float s = abs(q.x) <= ${TRACK.halfStraight.toFixed(3)} ? q.x : (sign(q.x) * ${TRACK.halfStraight.toFixed(3)} + ang * 52.5);
  float k = floor(s / 9.0 + 0.5) * 9.0;
  vec2 h = hash22b(vec2(k, sign(q.y)));
  float r = 3.6 + 1.2 * h.x;
  return step(length(vec2(s - k, abs(d - 16.0))), r * 0.92);
}

// streets and the housing beyond the campus
vec3 city(vec2 p, float fw, out float shade) {
  shade = 1.0;
  vec2 q = p - uTrackC;
  // street grid: ~240 m blocks, 24 m streets (asphalt), 4 m pavements
  vec2 cell = floor((q + vec2(185.0, 135.0)) / 240.0);
  vec2 l = (q + vec2(185.0, 135.0)) - cell * 240.0; // 0..240 within the cell
  float ed = min(min(l.x, 240.0 - l.x), min(l.y, 240.0 - l.y));
  vec3 asphalt = vec3(0.055, 0.056, 0.06) * (1.0 + (vnoise(p / 1.5) - 0.5) * 0.15 * detailWeight(1.5, fw));
  if (ed < 12.0) {
    vec3 col = asphalt;
    // lane markings: dashed white lanes, a double yellow centre line
    float along = (min(l.x, 240.0 - l.x) < min(l.y, 240.0 - l.y)) ? l.y : l.x;
    float across = (min(l.x, 240.0 - l.x) < min(l.y, 240.0 - l.y)) ? (l.x < 120.0 ? l.x : l.x - 240.0) : (l.y < 120.0 ? l.y : l.y - 240.0);
    float dash = step(fract(along / 9.0), 0.5);
    col = mix(col, vec3(0.6), paint(abs(across) - 4.0, 0.075, fw) * dash);
    col = mix(col, vec3(0.55, 0.42, 0.05), max(paint(across - 0.15, 0.06, fw), paint(across + 0.15, 0.06, fw)));
    return col;
  }
  if (ed < 16.0) {
    // pavement with street trees
    vec3 col = vec3(0.21, 0.20, 0.19);
    float along = (min(l.x, 240.0 - l.x) < min(l.y, 240.0 - l.y)) ? l.y : l.x;
    float k = floor(along / 8.0 + 0.5) * 8.0;
    float rd = ed - 14.0;
    float cov = fill(length(vec2(along - k, rd)) - 3.2, fw);
    col = mix(col, vec3(0.03, 0.065, 0.025) * (1.0 + (vnoise(p / 0.7) - 0.5) * 0.3 * detailWeight(0.7, fw)), cov);
    return col;
  }
  // a block: rows of slab towers (residential), lawns and trees between
  vec2 hb = hash22b(cell + 3.7);
  vec3 col = vec3(0.07, 0.10, 0.045) * (1.0 + (vnoise(p / 3.0) - 0.5) * 0.3 * detailWeight(3.0, fw));
  float tall = hb.x > 0.5 ? 75.0 : 30.0;
  for (int r = 0; r < 3; r++) {
    for (int c = 0; c < 2; c++) {
      vec2 bc = vec2(70.0 + 100.0 * float(c), 50.0 + 70.0 * float(r));
      vec2 hh = vec2(30.0, 8.0);
      float z = tall * (0.8 + 0.4 * fract(hb.y * 13.0 + float(r * 2 + c) * 0.31));
      float rf = fill(sdBox(l, bc, hh), fw);
      if (rf > 0.0) col = mix(col, roof(l, bc, hh, hb.y > 0.5 ? 1.0 : 0.75, fw), rf);
      else if (boxShadow(l, bc, hh, z) > 0.5) shade = 0.0;
    }
  }
  return col;
}

// The ground's albedo and sun visibility at p (metres from the person).
vec3 fieldAlbedo(vec2 p, float fw, out float vis) {
  vis = 1.0;
  float d = stadiumD(p);
  vec2 q = p - uTrackC;
  vec3 col;
  if (d < 0.0) {
    float stripe = sign(sin(3.14159 * (q.x / 5.0))) * detailWeight(5.0, fw);
    col = turf(p, fw, stripe);
    col = mix(col, vec3(0.72, 0.72, 0.70), pitchLines(p, fw));
  } else if (d < ${(TRACK.lanes * TRACK.lane + 0.6).toFixed(2)}) {
    col = trackSurface(p, fw);
    float lane = d / ${TRACK.lane.toFixed(2)};
    float ld = (fract(lane + 0.5) - 0.5) * ${TRACK.lane.toFixed(2)};
    float lines = paint(ld, 0.025, fw) * step(d, ${(TRACK.lanes * TRACK.lane + 0.05).toFixed(2)});
    // finish line across the lanes at the east end of the south straight
    lines = max(lines, paint(q.x - ${TRACK.halfStraight.toFixed(3)}, 0.025, fw) * step(q.y, 0.0));
    col = mix(col, vec3(0.72, 0.71, 0.68), lines);
  } else if (d < 13.0) {
    col = d < 10.6 ? vec3(0.16, 0.16, 0.17) : vec3(0.24, 0.235, 0.22);
  } else {
    float campusIn = fill(sdBox(q, vec2(15.0, 35.0), vec2(170.0, 150.0)), fw);
    float sh1 = 1.0, sh2 = 1.0;
    vec3 a = campusIn > 0.0 ? campus(p, fw, sh1) : vec3(0.0);
    vec3 b = campusIn < 1.0 ? city(p, fw, sh2) : vec3(0.0);
    col = mix(b, a, campusIn);
    vis = mix(sh2, sh1, campusIn);
  }
  vec4 t = trees(p, fw);
  col = mix(col, t.rgb, t.a);
  if (t.a < 0.5) vis = min(vis, 1.0 - treeShadow(p));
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
// The far field: the planet's average look plus its octaves (one call: the regional imagery can replace it).
vec3 farField(vec2 pM, float fw) {
  vec2 g = pM + uPersonM;
  vec3 dir = normalize(uHome * uEarthRadiusM + uHomeEast * g.x + uHomeNorth * g.y);
  return groundAlbedo(earthAlbedo(dir), groundDetail(pM, fw));
}
void main() {
  ${FRAG_START}
  vec2 pM = uTileOffM + vObjPos.xy * uUnitM;
  float fw = max(length(fwidth(pM)), 1e-9);
  float r = length(pM);
  // the near world (campus, streets) ends between 1.0 and 1.5 km from HOME; beyond, the far field
  float near = 1.0 - smoothstep(1000.0, 1500.0, r);
  float vis = 1.0;
  vec3 albedo = farField(pM, fw);
  if (near > 0.0) {
    float v2;
    vec3 a = fieldAlbedo(pM, fw, v2);
    albedo = mix(albedo, a, near);
    vis = mix(1.0, v2, near);
  }
  float ao = 1.0;
  if (uHasMaps > 0.5) {
    vec2 uv = (pM - uGroundRect.xz) / (uGroundRect.yw - uGroundRect.xz);
    if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
      vec4 L = texture2D(tGround, uv);
      vec2 uh = (pM - uHandRect.xz) / (uHandRect.yw - uHandRect.xz);
      if (all(greaterThan(uh, vec2(0.0))) && all(lessThan(uh, vec2(1.0)))) {
        // the finer map around the hand, blended in over its outer 10 %
        vec4 H = texture2D(tGroundHand, uh);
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
  // decade rings around the person: 1 m … 10 km (the spike's measuring aid; rings:0 hides them)
  float ring = 0.0;
  for (int i = 0; i < 5; i++) {
    float rr = pow(10.0, float(i));
    float a = (1.0 - smoothstep(0.5, 1.3, abs(r - rr) / fw)) * smoothstep(6.0, 14.0, rr / fw);
    ring = max(ring, a);
  }
  col = mix(col, vec3(0.92, 0.88, 0.8), 0.7 * ring * uRings);
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
}
`

export function humanGroundVisual(rings: RingsFlag): VisualFactory {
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
