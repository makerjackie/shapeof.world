/**
 * The first stage, built procedurally from public dimensions. Teaching model: no manufacturer
 * marks, only neutral engineering markings (roll bars, "TM-1", a small "teaching model").
 *
 * Frame: origin at the nozzle exit plane on the axis, +Y up the body. Station angles a are
 * measured from +X toward +Z; a part at a station has its local +Z pointing radially out.
 *
 * Parts: tank barrel with weld seams and a cable raceway; engine section; heat shield with
 * thermal boots; nine bell nozzles (eight around one) with copper-alloy liners and a gas
 * generator exhaust pipe beside each; black carbon interstage; four titanium grid fins that
 * fold, deploy and deflect; two cold-gas thruster pods; four carbon landing legs with hinge
 * clevises, telescoping pushers and pivoting foot pads.
 * Materials are baked once on the GPU: re-entry soot over white paint (heavier low down and on
 * one side), carbon weave, heat-darkened titanium, sooted copper. Soot pattern 示意.
 */

import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { bakeTextures, canvasTexture } from './bake'
import { NOISE_GLSL } from './glsl'
import {
  BODY_RADIUS,
  BOOSTER_LENGTH,
  COLD_GAS,
  ENGINE_BAY,
  ENGINE_POSITIONS,
  GRID_FIN,
  INTERSTAGE_BOTTOM,
  LEG,
  NOZZLE_EXIT_RADIUS,
  STATIONS,
} from './rocket-geometry'

const R = BODY_RADIUS
const TAU = Math.PI * 2
const DEG = Math.PI / 180
const TANK_LENGTH = INTERSTAGE_BOTTOM - ENGINE_BAY
const CIRCUMFERENCE = TAU * R
/** Throat height above the exit plane and throat radius, m (示意). */
const THROAT_HEIGHT = 1.25
const THROAT_RADIUS = 0.13
/** Top of the combustion chamber (the injector face), m above the exit plane. */
const CHAMBER_TOP = 1.95

export type BoosterPose = {
  /** 0 stowed .. 1 locked. */
  legs: number
  /** 0 folded .. 1 deployed. */
  gridFins: number
  /** Deflection of each fin about its span axis, radians. */
  finDeflection: ReadonlyArray<number>
  /** Lit engines (indices into ENGINE_POSITIONS). */
  firing: ReadonlyArray<number>
  /** Throttle as a fraction of rated flow, for the nozzle glow. */
  throttle: number
  time: number
}

export type BoosterQuality = 'high' | 'low'

/** Unit vector of a station angle in the base plane. */
function radial(angle: number) {
  return new T.Vector3(Math.cos(angle), 0, Math.sin(angle))
}

/** u coordinate of the barrel texture for a station angle (CylinderGeometry: θ from +Z toward +X). */
export function stationU(angle: number) {
  return ((((Math.PI / 2 - angle) / TAU) % 1) + 1) % 1
}

// ---------------------------------------------------------------------------------------------
// Baked textures

const SKIN_BAKE = /* glsl */ `
uniform sampler2D marks;
uniform vec2 sizeM;
uniform float baseY;
uniform vec2 texel;
uniform vec4 legX;
uniform vec3 legSpan; // hinge height, tip height, root width
uniform float raceX;

float heightAt(vec2 m) {
  float y = baseY + m.y;
  float h = 0.0;
  // Circumferential friction-stir weld seams. 示意 spacing.
  for (int i = 0; i < 7; i++) {
    float yk = float(i) == 0.0 ? 4.6 : (float(i) == 1.0 ? 10.9 : (float(i) == 2.0 ? 17.1 : (float(i) == 3.0 ? 23.3 : (float(i) == 4.0 ? 28.4 : (float(i) == 5.0 ? 34.6 : 39.9)))));
    float d = (y - yk) / 0.014;
    h -= 0.0016 * exp(-d * d);
    h += 0.0007 * exp(-pow((y - yk - 0.03) / 0.01, 2.0)) + 0.0007 * exp(-pow((y - yk + 0.03) / 0.01, 2.0));
  }
  // Engine-section panels and a row of fasteners at its top edge.
  if (y < 4.6) {
    float px = fract(m.x / 0.72);
    h -= 0.0012 * exp(-pow((px - 0.5) / 0.012, 2.0));
  }
  float fy = (y - 4.5) / 0.012;
  float fx = fract(m.x / 0.16) - 0.5;
  h += 0.0012 * exp(-fy * fy - fx * fx * 900.0);
  // Gentle oil-canning of the thin skin.
  h += 0.0006 * (rlFbm2(vec2(m.x * 0.7, y * 0.35), 3) - 0.5);
  return h;
}

float wrapDist(float x, float centre) {
  float d = abs(x - centre);
  return min(d, sizeM.x - d);
}

void bake(vec2 uv, out vec4 c[3]) {
  vec2 m = uv * sizeM;
  float y = baseY + m.y;
  float x = m.x;
  vec4 mk = texture(marks, uv);

  // White paint (#EDEDEA); warmth comes from the light, not the material.
  vec3 paint = vec3(0.846, 0.846, 0.823) * (0.97 + 0.04 * rlNoise2(m * 2.3));
  paint = mix(paint, vec3(0.022, 0.022, 0.024), mk.r);
  paint = mix(paint, vec3(0.55, 0.12, 0.08), mk.g);

  // Re-entry soot laid down by the entry-burn plume wrapping the stage: near-black (albedo about
  // 0.03-0.05) and hard-edged, in streaks drawn out along the body (about 40:1, some 30-80 across
  // the circumference), with mottled thin patches. Coverage by height above the nozzle exit:
  // about 85 % below 15 m, about half from 15 to 27 m, then thin runs over a patchy grey film up
  // to the interstage. Brown only in a thin band at the soot edge. Heavier on one side, gathering
  // at the weld seams and beside the raceway. 示意: a pattern after photographs of flown stages.
  float side = 0.5 + 0.5 * cos(6.2831853 * (uv.x - 0.30));
  vec2 warp = vec2(rlFbm2(m * vec2(0.3, 0.035) + 3.0, 4), rlFbm2(m * vec2(0.3, 0.035) + 9.0, 4)) - 0.5;
  // Streaks 0.3-1.5 m across and tens of metres long (the entry plume ran down the body), with
  // a coarser layer so the coverage is broken into bands, not brushed into fine lines.
  float narrow = rlFbm2(vec2(x * 1.9 + warp.x * 2.0, y * 0.07), 5);
  float wide = rlFbm2(vec2(x * 0.55 + warp.y * 1.2, y * 0.03) + 7.0, 4);
  float blotch = rlFbm2(m * vec2(0.55, 0.22) + 3.0, 4);
  float field = 0.45 * narrow + 0.35 * wide + 0.2 * blotch;
  // Coverage: about 85 % up to 20 m above the nozzle exit, about half from 20 to 35 m, then thin
  // runs only.
  float threshold = mix(0.445, 0.5, smoothstep(18.0, 22.0, y));
  threshold = mix(threshold, 0.6, smoothstep(33.0, 37.0, y));
  threshold -= 0.05 * (side - 0.5);
  float weld = 0.0;
  for (int i = 0; i < 7; i++) {
    float yk = float(i) == 0.0 ? 4.6 : (float(i) == 1.0 ? 10.9 : (float(i) == 2.0 ? 17.1 : (float(i) == 3.0 ? 23.3 : (float(i) == 4.0 ? 28.4 : (float(i) == 5.0 ? 34.6 : 39.9)))));
    weld = max(weld, exp(-pow((y - yk) / 0.09, 2.0)));
  }
  float race = exp(-pow(wrapDist(x, raceX) / 0.45, 2.0));
  threshold -= 0.05 * weld + 0.04 * race;
  float soot = smoothstep(threshold - 0.012, threshold + 0.012, field);
  // Up high, only thin runs survive.
  float runs = smoothstep(0.63, 0.66, rlFbm2(vec2(x * 8.0, y * 0.045) + 21.0, 4)) * smoothstep(25.0, 33.0, y);
  soot = max(soot, runs);
  // A thin brown fringe (1-5 cm) where the soot ends.
  float fringe = smoothstep(threshold - 0.03, threshold - 0.012, field) * (1.0 - soot);
  // Leg shadows: the stowed legs covered the paint during entry, leaving four clean white
  // tapered stripes (the most recognisable mark of a flown stage).
  float legShade = 0.0;
  for (int i = 0; i < 4; i++) {
    float lx = legX[i];
    float tt = clamp((y - legSpan.x) / (legSpan.y - legSpan.x), 0.0, 1.0);
    float halfW = 0.5 * legSpan.z * (1.0 - 0.55 * tt) + 0.06;
    float inside = smoothstep(halfW + 0.05, halfW - 0.05, wrapDist(x, lx));
    inside *= smoothstep(legSpan.x - 1.2, legSpan.x - 0.6, y) * smoothstep(legSpan.y + 0.15, legSpan.y - 0.6, y);
    legShade = max(legShade, inside);
  }
  soot *= 1.0 - legShade;
  fringe *= 1.0 - legShade;
  // Thick soot near black with a little warmth (#1E1A17 to #2A2622 in light), thin mottled patches
  // a dark grey: linear albedo about 0.025 to 0.045. Every value in these bakes is linear: the
  // render targets are plain RGBA8 and three.js does not decode them (r183 decodes only video
  // textures in the shader), so the sRGB "encodings" of pass 3 made the soot, the legs, the
  // interstage and the heat shield five to ten times too light.
  float mottle = smoothstep(0.35, 0.75, rlFbm2(m * vec2(1.8, 0.6) + 41.0, 4));
  vec3 sootColor = mix(vec3(0.045, 0.041, 0.037), vec3(0.027, 0.024, 0.021), mottle);
  // Above the heavy soot, a patchy neutral grey film (flown boosters are grey up there, not white).
  float film = smoothstep(20.0, 28.0, y) * smoothstep(0.42, 0.62, rlFbm2(vec2(x * 1.3, y * 0.06) + 31.0, 4)) * (1.0 - legShade);
  vec3 albedo = mix(paint, vec3(0.3, 0.3, 0.29), film * 0.7);
  albedo = mix(albedo, vec3(0.078, 0.051, 0.03), fringe * 0.7);
  albedo = mix(albedo, sootColor, soot);

  // Matte paint 0.58, dry soot 0.92; the soot also reflects much less (alpha: specular strength),
  // so the stage in shadow reads as dark paint and soot, not as a pipe mirroring the sky.
  float rough = mix(0.58, 0.92, soot) + film * 0.05 - legShade * 0.04;
  float spec = mix(1.0, 0.25, soot) * (1.0 - 0.3 * film);
  float fine = rlFbm2(m * 3.0 + 13.0, 3);

  float h0 = heightAt(m);
  float hx = heightAt(m + vec2(texel.x, 0.0));
  float hy = heightAt(m + vec2(0.0, texel.y));
  vec3 n = normalize(vec3(-(hx - h0) / texel.x, -(hy - h0) / texel.y, 1.0));
  c[0] = vec4(albedo, 1.0);
  c[1] = vec4(1.0, clamp(rough, 0.05, 1.0), 0.0, spec);
  c[2] = vec4(n * 0.5 + 0.5, 1.0);
}
`

const INTERSTAGE_BAKE = /* glsl */ `
uniform vec2 sizeM;
void bake(vec2 uv, out vec4 c[2]) {
  vec2 m = uv * sizeM;
  float panel = floor(m.x / (sizeM.x / 8.0));
  // Black composite, linear albedo about 0.02.
  vec3 carbon = vec3(0.019, 0.019, 0.021) * (0.9 + 0.2 * rlHash12(vec2(panel, 3.0)));
  float seam = exp(-pow((fract(m.x / (sizeM.x / 8.0)) - 0.0) / 0.004, 2.0)) + exp(-pow((fract(m.x / (sizeM.x / 8.0)) - 1.0) / 0.004, 2.0));
  float bolts = 0.0;
  for (int i = 0; i < 2; i++) {
    float yb = i == 0 ? 0.09 : sizeM.y - 0.09;
    float d = length(vec2((fract(m.x / 0.14) - 0.5) * 0.14, m.y - yb));
    bolts = max(bolts, smoothstep(0.018, 0.011, d));
  }
  // Heat haze and soot: browner low down, scuffs.
  float haze = smoothstep(2.5, 0.0, m.y) * 0.5 + 0.18 * rlFbm2(m * vec2(1.2, 0.6), 5);
  vec3 albedo = mix(carbon, vec3(0.047, 0.036, 0.03), clamp(haze, 0.0, 1.0) * 0.6);
  albedo = mix(albedo, vec3(0.007), seam * 0.8);
  albedo = mix(albedo, vec3(0.32, 0.32, 0.33), bolts);
  float scuff = smoothstep(0.8, 0.95, rlFbm2(m * vec2(6.0, 2.0) + 9.0, 4));
  albedo = mix(albedo, vec3(0.047, 0.045, 0.043), scuff * 0.5);
  float rough = mix(0.32, 0.62, haze) + scuff * 0.2 - bolts * 0.1;
  c[0] = vec4(albedo, 1.0);
  c[1] = vec4(1.0, clamp(rough, 0.1, 1.0), bolts * 0.9, 1.0);
}
`

const TWILL_BAKE = /* glsl */ `
void bake(vec2 uv, out vec4 c[1]) {
  // 2x2 twill: tows alternate over two, under two, shifted by one each row.
  vec2 cell = uv * 8.0;
  vec2 id = floor(cell);
  vec2 f = fract(cell);
  float over = mod(id.x + id.y, 4.0) < 2.0 ? 1.0 : 0.0;
  float along = over > 0.5 ? f.y : f.x;
  float across = over > 0.5 ? f.x : f.y;
  float bump = sin(across * 3.14159) * 0.9 + 0.1 * sin(along * 3.14159);
  float dx = over > 0.5 ? cos(across * 3.14159) : 0.0;
  float dy = over > 0.5 ? 0.0 : cos(across * 3.14159);
  vec3 n = normalize(vec3(-dx * 0.35, -dy * 0.35, 1.0));
  c[0] = vec4(n * 0.5 + 0.5, bump);
}
`

const LEG_BAKE = /* glsl */ `
void bake(vec2 uv, out vec4 c[2]) {
  // Black carbon fibre (albedo about 0.05-0.06, #3E3F42 in light) with soot and scuffs, heavier
  // toward the foot (the end nearest the flame when deployed). 示意.
  vec2 m = uv * vec2(1.0, 8.5);
  // Linear albedo about 0.05 (soot about 0.02, scuffs about 0.09).
  vec3 carbon = vec3(0.05, 0.052, 0.057);
  float soot = smoothstep(0.42, 0.8, rlFbm2(vec2(m.x * 5.0, m.y * 0.6), 5)) * (0.3 + 0.7 * smoothstep(2.0, 8.5, m.y));
  float scuff = smoothstep(0.7, 0.9, rlFbm2(vec2(m.x * 14.0, m.y * 2.0) + 7.0, 4));
  float edge = smoothstep(0.44, 0.5, abs(uv.x - 0.5));
  vec3 albedo = mix(carbon, vec3(0.02, 0.019, 0.018), soot * 0.7);
  albedo = mix(albedo, vec3(0.09, 0.09, 0.092), scuff * 0.35 + edge * 0.25);
  c[0] = vec4(albedo, 1.0);
  c[1] = vec4(1.0, 0.45 + soot * 0.25 + scuff * 0.08, 0.0, 1.0);
}
`

const SHIELD_BAKE = /* glsl */ `
void bake(vec2 uv, out vec4 c[2]) {
  vec2 p = uv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float tiles = smoothstep(0.02, 0.0, abs(fract(a * 24.0 / 6.2831853) - 0.5) - 0.48) + smoothstep(0.015, 0.0, abs(fract(r * 9.0) - 0.5) - 0.485);
  float burn = rlFbm2(p * 4.0, 5);
  // Heat shield: dark, sooty (linear albedo about 0.05-0.09).
  vec3 base = mix(vec3(0.089, 0.084, 0.078), vec3(0.051, 0.047, 0.043), smoothstep(0.3, 0.7, burn));
  base = mix(base, vec3(0.17, 0.16, 0.155), smoothstep(0.7, 0.9, rlFbm2(p * 11.0 + 4.0, 3)) * 0.5);
  base *= 1.0 - tiles * 0.35;
  c[0] = vec4(base, 1.0);
  c[1] = vec4(1.0, 0.82, 0.05, 1.0);
}
`

function drawMarks(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = 'rgb(0,0,0)'
  ctx.fillRect(0, 0, width, height)
  // Work in metres: x around the body from u = 0, y down from the top of the tank.
  ctx.save()
  ctx.scale(width / CIRCUMFERENCE, height / TANK_LENGTH)
  const topY = (h: number) => INTERSTAGE_BOTTOM - h
  const black = 'rgb(255,0,0)'
  const red = 'rgb(0,255,0)'
  // Roll-alignment ladder: alternating black squares low on the barrel, beside the serial.
  const rollX = stationU((200 * Math.PI) / 180) * CIRCUMFERENCE + 1.35
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = black
    ctx.fillRect(rollX + (i % 2) * 0.42, topY(7.2 - i * 0.42), 0.42, 0.42)
  }
  // A thin roll line down the barrel opposite the raceway.
  ctx.fillStyle = black
  ctx.fillRect(stationU(Math.PI) * CIRCUMFERENCE - 0.02, topY(33.5), 0.04, 27)
  // Serial: TM-1, reading up the body (where a logo might be on a real vehicle); high enough that
  // the soot only takes part of it.
  const serialX = stationU((200 * Math.PI) / 180) * CIRCUMFERENCE - 0.9
  ctx.save()
  ctx.translate(serialX, topY(12.5))
  ctx.rotate(-Math.PI / 2)
  ctx.fillStyle = black
  ctx.font = '700 1.75px "Inter", "Helvetica Neue", Arial, sans-serif'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('TM-1', 0, 0)
  ctx.font = '600 0.3px "Inter", "Helvetica Neue", Arial, sans-serif'
  ctx.fillText('TEACHING MODEL', 0.05, 0.55)
  ctx.font = '600 0.3px "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif'
  ctx.fillText('教学模型 · 按公开尺寸自建', 0.05, 0.98)
  ctx.restore()
  // Small service stencils (fill and vent panels), red.
  ctx.fillStyle = red
  ctx.font = '700 0.16px "Inter", Arial, sans-serif'
  const raceX = stationU(0) * CIRCUMFERENCE
  ctx.fillText('RP-1', raceX + 0.32, topY(3.4))
  ctx.fillText('LOX', raceX + 0.32, topY(37.2))
  ctx.fillStyle = black
  ctx.fillRect(raceX + 0.3, topY(3.25), 0.5, 0.025)
  ctx.fillRect(raceX + 0.3, topY(37.05), 0.5, 0.025)
  ctx.restore()
}

// ---------------------------------------------------------------------------------------------
// Geometry

/**
 * Bell contour from the throat to the exit: a Rao-style thrust-optimised bell approximated by a
 * quadratic Bézier, 30° just past the throat and about 8° at the exit, about 1.25 m long.
 * Above the throat a short converging section and the combustion chamber, closed by the
 * injector face, so the inside of the engine is never see-through. Dimensions 示意 (exit from
 * the derived 0.93 m; throat about 0.26 m across).
 */
function bellProfile(segments = 26): Array<T.Vector2> {
  const rt = THROAT_RADIUS
  const re = NOZZLE_EXIT_RADIUS
  const L = THROAT_HEIGHT
  const tn = Math.tan(30 * DEG)
  const te = Math.tan(8 * DEG)
  const x1 = (re - rt - te * L) / (tn - te)
  const r1 = rt + tn * x1
  const points: Array<T.Vector2> = []
  // Chamber and converging section above the throat (top first).
  points.push(new T.Vector2(0.0, CHAMBER_TOP + 0.02))
  points.push(new T.Vector2(0.17, CHAMBER_TOP))
  points.push(new T.Vector2(0.22, CHAMBER_TOP - 0.06))
  points.push(new T.Vector2(0.22, L + 0.2))
  points.push(new T.Vector2(0.17, L + 0.08))
  for (let i = 0; i <= segments; i++) {
    const s = i / segments
    // Quadratic Bézier: axial distance below the throat and radius.
    const ax = 2 * (1 - s) * s * x1 + s * s * L
    const r = (1 - s) * (1 - s) * rt + 2 * (1 - s) * s * r1 + s * s * re
    points.push(new T.Vector2(r, L - ax))
  }
  // Top to bottom: reverse so the lathe's front faces point outward.
  return points.reverse()
}

function nozzleGeometries(radial: number) {
  const profile = bellProfile()
  const outer = new T.LatheGeometry(profile, radial)
  const inner = new T.LatheGeometry(
    profile.map((p) => new T.Vector2(Math.max(0, p.x - 0.01), p.y)),
    radial,
  )
  // Inner wall colour and glow along the bell: copper and hot near the throat, sooty toward the exit.
  const pos = inner.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  const glow = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const nearThroat = Math.min(1, Math.max(0, (y - THROAT_HEIGHT * 0.45) / (THROAT_HEIGHT * 0.55)))
    // #2A2622 sooty wall, toward copper (#7a4a33) near the throat; the chamber is dark.
    const chamber = y > THROAT_HEIGHT + 0.05 ? 1 : 0
    colors[i * 3] = chamber ? 0.02 : 0.023 + (0.17 - 0.023) * nearThroat ** 1.5
    colors[i * 3 + 1] = chamber ? 0.017 : 0.019 + (0.065 - 0.019) * nearThroat ** 1.5
    colors[i * 3 + 2] = chamber ? 0.015 : 0.016 + (0.032 - 0.016) * nearThroat ** 1.5
    // A lit engine glows along the whole bell (the hot gas fills it), most near the throat.
    glow[i] = chamber ? 1 : 0.28 + 0.72 * nearThroat ** 2
  }
  inner.setAttribute('color', new T.BufferAttribute(colors, 3))
  inner.setAttribute('glow', new T.BufferAttribute(glow, 1))
  // Outer wall: dark grey-brown (albedo about 0.08), heat-tinted bands near the exit (bronze
  // and a little blue). 示意
  const opos = outer.getAttribute('position')
  const ocolors = new Float32Array(opos.count * 3)
  for (let i = 0; i < opos.count; i++) {
    const y = opos.getY(i)
    const band = Math.exp(-(((y - 0.42) / 0.16) ** 2))
    const blue = Math.exp(-(((y - 0.7) / 0.12) ** 2))
    ocolors[i * 3] = 0.085 + 0.05 * band + 0.005 * blue
    ocolors[i * 3 + 1] = 0.072 + 0.03 * band + 0.012 * blue
    ocolors[i * 3 + 2] = 0.062 + 0.012 * band + 0.03 * blue
  }
  outer.setAttribute('color', new T.BufferAttribute(ocolors, 3))
  const lip = new T.TorusGeometry(NOZZLE_EXIT_RADIUS - 0.004, 0.016, 8, radial).rotateX(Math.PI / 2)
  const lipColors = new Float32Array(lip.getAttribute('position').count * 3).fill(0.035)
  lip.setAttribute('color', new T.BufferAttribute(lipColors, 3))
  const outerAll = mergeGeometries([outer.toNonIndexed(), lip.toNonIndexed()])
  ;[outer, lip].forEach((g) => g.dispose())
  return { outer: outerAll, inner }
}

function bootGeometry(radial: number) {
  const points: Array<T.Vector2> = []
  for (let i = 0; i <= 10; i++) {
    const s = i / 10
    const r = 0.56 - 0.24 * s + 0.03 * Math.sin(s * Math.PI * 5)
    points.push(new T.Vector2(r, ENGINE_BAY + 0.01 - 0.26 * s))
  }
  return new T.LatheGeometry(points.reverse(), radial)
}

function heatShieldGeometry() {
  const shape = new T.Shape()
  shape.absarc(0, 0, R - 0.01, 0, TAU, false)
  for (const [x, z] of ENGINE_POSITIONS) {
    const hole = new T.Path()
    hole.absarc(x, z, 0.54, 0, TAU, true)
    shape.holes.push(hole)
  }
  const geometry = new T.ShapeGeometry(shape, 48)
  // Shape lies in XY; turn it to face down (-Y) in the base plane.
  geometry.rotateX(Math.PI / 2)
  const uv = geometry.getAttribute('uv')
  const pos = geometry.getAttribute('position')
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * R) + 0.5, pos.getZ(i) / (2 * R) + 0.5)
  geometry.translate(0, ENGINE_BAY, 0)
  return geometry
}

/** Gas generator exhaust pipe beside a nozzle: down from the heat shield, bending outboard. */
function ggPipeGeometry(radialSegments: number) {
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(0, ENGINE_BAY - 0.02, 0),
    new T.Vector3(0, ENGINE_BAY - 0.45, 0.02),
    new T.Vector3(0, 0.55, 0.07),
    new T.Vector3(0, 0.3, 0.12),
  ])
  return new T.TubeGeometry(curve, 16, 0.075, radialSegments, false)
}

/** Where each gas-generator pipe sits beside its nozzle: (x, z, yaw). */
export const GG_PIPES: ReadonlyArray<{ x: number; z: number; yaw: number }> = ENGINE_POSITIONS.map(([x, z], index) => {
  if (index === 0) return { x: -0.36, z: -0.36, yaw: (-3 * Math.PI) / 4 }
  const a = Math.atan2(z, x)
  // Tucked in the gap between neighbouring bells, slightly inboard.
  const b = a + Math.PI / 8
  const r = Math.hypot(x, z) - 0.05
  return { x: r * Math.cos(b), z: r * Math.sin(b), yaw: b }
})

/** Exit point of a gas generator pipe in booster coordinates. */
export function ggExitLocal(index: number, target = new T.Vector3()) {
  const pipe = GG_PIPES[index]
  // The pipe's local +Z offset (0.12) rotated by yaw about Y.
  return target.set(pipe.x + Math.sin(pipe.yaw) * 0.12, 0.3, pipe.z + Math.cos(pipe.yaw) * 0.12)
}

function gridFinGeometry(quality: BoosterQuality) {
  const { span, width, depth } = GRID_FIN
  const parts: Array<T.BufferGeometry> = []
  const inner = 0.16 // distance from the hinge to the frame's inner edge
  const x0 = inner
  const x1 = inner + span
  const z0 = -width / 2
  const z1 = width / 2
  const frame = 0.055
  const webDepth = depth * 0.72
  const add = (g: T.BufferGeometry) => parts.push(g)
  // Outer frame (chamfered corners on the outboard side).
  add(new T.BoxGeometry(span, depth, frame).translate((x0 + x1) / 2, 0, z0 + frame / 2))
  add(new T.BoxGeometry(span, depth, frame).translate((x0 + x1) / 2, 0, z1 - frame / 2))
  add(new T.BoxGeometry(frame, depth, width).translate(x0 + frame / 2, 0, 0))
  add(new T.BoxGeometry(frame * 1.2, depth, width - 0.18).translate(x1 - frame * 0.6, 0, 0))
  for (const sz of [-1, 1]) {
    const chamfer = new T.BoxGeometry(0.14, depth, frame).rotateY(sz * Math.PI / 4)
    chamfer.translate(x1 - 0.06, 0, sz * (width / 2 - 0.06))
    add(chamfer)
  }
  // Diagonal lattice at ±45°, clipped to the frame. Webs about 1/8.5 of the cell pitch (thinner
  // ones alias into a blue sky-coloured mesh at 1080p).
  const pitch = quality === 'high' ? 0.115 : 0.16
  const web = pitch / 8.5
  for (const dir of [1, -1]) {
    for (let c = -3; c <= 3; c += pitch / Math.SQRT2) {
      // Line: z = dir * (x - x0) + c * ... parametrised by offset c along the normal.
      const nx = -dir / Math.SQRT2
      const nz = 1 / Math.SQRT2
      const px = (x0 + x1) / 2 + nx * c
      const pz = nz * c
      // Clip the infinite line through (px, pz) with direction (1, dir)/√2 to the frame box.
      const dx = 1 / Math.SQRT2
      const dz = dir / Math.SQRT2
      let tMin = -10
      let tMax = 10
      const clip = (p: number, d: number, lo: number, hi: number) => {
        if (Math.abs(d) < 1e-9) {
          if (p < lo || p > hi) tMin = 1
          return
        }
        const a = (lo - p) / d
        const b = (hi - p) / d
        tMin = Math.max(tMin, Math.min(a, b))
        tMax = Math.min(tMax, Math.max(a, b))
      }
      clip(px, dx, x0 + frame * 0.5, x1 - frame * 0.5)
      clip(pz, dz, z0 + frame * 0.5, z1 - frame * 0.5)
      const length = tMax - tMin
      if (length < 0.04) continue
      const mid = (tMin + tMax) / 2
      const bar = new T.BoxGeometry(length, webDepth, web, 1, 2, 1)
      bar.rotateY(-Math.atan2(dz, dx))
      bar.translate(px + dx * mid, 0, pz + dz * mid)
      add(bar)
    }
  }
  // Root fitting and shaft to the hinge.
  add(new T.BoxGeometry(inner + 0.05, depth * 0.55, 0.3).translate(inner / 2, 0, 0))
  add(new T.CylinderGeometry(0.06, 0.06, inner + 0.1, 12).rotateZ(Math.PI / 2).translate(inner / 2, 0, 0))
  const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()))
  parts.forEach((g) => g.dispose())
  // Heat tint as vertex colour: darker and browner toward the outboard edge and the windward face.
  const pos = merged.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    // Burnt titanium: charcoal (albedo 0.10-0.15), darkest at the outboard edge and the face that
    // met the flow; a bronze-purple heat tint only on the windward edge (about a quarter of the
    // fin). Inside the cells the walls are shaded (ambient occlusion, 50-70 % darker at
    // mid-depth). 示意
    const out = Math.min(1, Math.max(0, (x - x0) / span))
    const n = 0.5 + 0.5 * Math.sin(x * 9.1 + z * 7.3) * Math.cos(z * 5.7 - x * 3.1)
    const burn = Math.min(1, 0.2 + 0.5 * out + 0.2 * n - 0.1 * Math.sign(y))
    const windward = y < -depth * 0.25 && out > 0.55 ? 1 : 0
    const inCell = x > x0 + frame * 1.2 && x < x1 - frame * 1.3 && Math.abs(z) < width / 2 - frame * 1.2
    const ao = inCell ? 0.32 + 0.68 * Math.min(1, Math.abs(y) / (webDepth / 2)) ** 1.5 : 1
    const grey = (0.145 - 0.06 * burn) * ao
    colors[i * 3] = grey + 0.025 * windward
    colors[i * 3 + 1] = grey * 0.97 + 0.004 * windward
    colors[i * 3 + 2] = grey * 0.94 + 0.018 * windward
  }
  merged.setAttribute('color', new T.BufferAttribute(colors, 3))
  return merged
}

function finHousingGeometry() {
  const parts = [
    new T.BoxGeometry(0.62, 0.72, 0.3).translate(0, 0, -0.04),
    new T.CylinderGeometry(0.13, 0.13, 0.36, 16).rotateX(Math.PI / 2).translate(0, -0.12, 0.06),
    new T.BoxGeometry(0.4, 0.14, 0.42).translate(0, -0.42, -0.04),
  ]
  const merged = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return merged
}

function coldGasPodGeometry() {
  const parts: Array<T.BufferGeometry> = [new T.BoxGeometry(0.56, 0.42, 0.26).translate(0, 0, 0.1)]
  const nozzle = (dir: T.Vector3, at: T.Vector3) => {
    const cone = new T.CylinderGeometry(0.028, 0.052, 0.12, 12, 1, true)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize())
    cone.applyQuaternion(q)
    cone.translate(at.x, at.y, at.z)
    parts.push(cone)
  }
  nozzle(new T.Vector3(1, 0, 0.2), new T.Vector3(0.32, 0.08, 0.14))
  nozzle(new T.Vector3(-1, 0, 0.2), new T.Vector3(-0.32, 0.08, 0.14))
  nozzle(new T.Vector3(0.3, 0, 1), new T.Vector3(0.12, -0.06, 0.28))
  nozzle(new T.Vector3(-0.3, 0, 1), new T.Vector3(-0.12, -0.06, 0.28))
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
  parts.forEach((g) => g.dispose())
  return merged
}

/**
 * A tapered leg beam: local +Y along the leg from the hinge, +Z outward when stowed. Wide and
 * deep at the root (about 1.1 m) and narrow at the foot (about 0.5 m), with a ridged inner
 * face so it reads as a truss member rather than a plank. 示意 shape.
 */
function legGeometry() {
  const L = LEG.length
  const geometry = new T.BoxGeometry(1, L, 1, 4, 24, 2).translate(0, L / 2, 0)
  const pos = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / L
    const width = 1.1 - 0.6 * t
    const thick = 0.5 - 0.24 * t
    const x = pos.getX(i)
    const z = pos.getZ(i)
    // Outer face (z > 0) rounded like the body it lies against; inner face pinched to a ridge.
    const bulge = z > 0 ? 0.07 * (1 - (2 * x) ** 2) : 0
    const pinch = z < 0 ? 1 - 0.55 * Math.abs(2 * x) : 1
    pos.setXYZ(i, x * width * (z < 0 ? 0.92 : 1), pos.getY(i), z * thick * pinch + bulge + 0.02)
    uv.setXY(i, x + 0.5, t)
  }
  geometry.computeVertexNormals()
  const foot = new T.BoxGeometry(0.42, 0.42, 0.28).translate(0, L - 0.1, 0.0)
  const merged = mergeGeometries([geometry.toNonIndexed(), foot.toNonIndexed()])
  geometry.dispose()
  foot.dispose()
  return merged
}

function footPadGeometry() {
  // A flat, solid foot about 1 m across and 0.15 m thick (no hole, no ball under it), on a short
  // block to the leg's end. Rest normal +Z (flat against the body when stowed).
  const pad = new T.CylinderGeometry(0.5, 0.53, 0.15, 28).rotateX(Math.PI / 2)
  const block = new T.BoxGeometry(0.36, 0.36, 0.22).translate(0, 0, -0.17)
  const merged = mergeGeometries([pad.toNonIndexed(), block.toNonIndexed()])
  pad.dispose()
  block.dispose()
  return merged
}

function hingeGeometry() {
  const parts = [
    new T.BoxGeometry(0.12, 0.5, 0.36).translate(-0.38, 0, 0.02),
    new T.BoxGeometry(0.12, 0.5, 0.36).translate(0.38, 0, 0.02),
    new T.CylinderGeometry(0.07, 0.07, 0.95, 14).rotateZ(Math.PI / 2),
    new T.BoxGeometry(1.0, 0.22, 0.12).translate(0, -0.3, -0.12),
  ]
  const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()))
  parts.forEach((g) => g.dispose())
  return merged
}

function raceway(): T.BufferGeometry {
  // A cable tunnel along the barrel at station angle 0, with UVs that index the barrel texture.
  const y0 = ENGINE_BAY + 2.4
  const y1 = INTERSTAGE_BOTTOM - 0.25
  const geometry = new T.BoxGeometry(0.4, y1 - y0, 0.14, 1, 40, 1)
  geometry.translate(0, (y0 + y1) / 2, R + 0.05)
  // Station angle 0 → rotate so local +Z points to +X.
  geometry.rotateY(Math.PI / 2)
  const pos = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const theta = Math.atan2(x, z)
    uv.setXY(i, ((theta / TAU) % 1 + 1) % 1, (pos.getY(i) - ENGINE_BAY) / TANK_LENGTH)
  }
  return geometry
}

// ---------------------------------------------------------------------------------------------

export function buildBooster(renderer: T.WebGLRenderer, quality: BoosterQuality) {
  const high = quality === 'high'
  const radial = high ? 128 : 72
  const disposables: Array<{ dispose: () => void }> = []
  const keep = <D extends { dispose: () => void }>(item: D) => (disposables.push(item), item)
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  // --- Baked textures
  const marks = keep(canvasTexture(high ? 1024 : 512, high ? 4096 : 2048, (ctx) => drawMarks(ctx, ctx.canvas.width, ctx.canvas.height)))
  const skinW = high ? 1024 : 512
  const skinH = high ? 4096 : 2048
  const [skinAlbedo, skinOrm, skinNormal] = bakeTextures(renderer, {
    width: skinW,
    height: skinH,
    outputs: 3,
    shader: SKIN_BAKE,
    uniforms: {
      marks: { value: marks },
      sizeM: { value: new T.Vector2(CIRCUMFERENCE, TANK_LENGTH) },
      baseY: { value: ENGINE_BAY },
      texel: { value: new T.Vector2(CIRCUMFERENCE / skinW, TANK_LENGTH / skinH) },
      legX: { value: new T.Vector4(...STATIONS.map((a) => stationU(a) * CIRCUMFERENCE)) },
      legSpan: { value: new T.Vector3(LEG.hingeHeight, LEG.hingeHeight + LEG.length, 1.1) },
      raceX: { value: stationU(0) * CIRCUMFERENCE },
    },
    anisotropy,
    // Linear values (see SKIN_BAKE): no colour space to decode.
    colorSpaceSRGB: [false, false, false],
  }).map(keep)
  const [interAlbedo, interOrm] = bakeTextures(renderer, {
    width: high ? 1024 : 512,
    height: high ? 512 : 256,
    outputs: 2,
    shader: INTERSTAGE_BAKE,
    uniforms: { sizeM: { value: new T.Vector2(CIRCUMFERENCE, BOOSTER_LENGTH - INTERSTAGE_BOTTOM) } },
    anisotropy,
    colorSpaceSRGB: [false, false],
  }).map(keep)
  const [twill] = bakeTextures(renderer, { width: 128, height: 128, outputs: 1, shader: TWILL_BAKE, anisotropy }).map(keep)
  twill.wrapT = T.RepeatWrapping
  twill.repeat.set(Math.round(CIRCUMFERENCE / 0.05), Math.round((BOOSTER_LENGTH - INTERSTAGE_BOTTOM) / 0.05))
  const [legAlbedo, legOrm] = bakeTextures(renderer, {
    width: 128,
    height: 512,
    outputs: 2,
    shader: LEG_BAKE,
    anisotropy,
    colorSpaceSRGB: [false, false],
  }).map(keep)
  const [shieldAlbedo, shieldOrm] = bakeTextures(renderer, {
    width: 512,
    height: 512,
    outputs: 2,
    shader: SHIELD_BAKE,
    anisotropy,
    colorSpaceSRGB: [false, false],
  }).map(keep)

  // --- Materials
  // More sky on the paint than the scene default: the side away from the low sun reads as grey
  // paint and soot under the sky, not a black pole.
  const skin = keep(
    new T.MeshPhysicalMaterial({
      map: skinAlbedo,
      roughnessMap: skinOrm,
      metalnessMap: skinOrm,
      normalMap: skinNormal,
      roughness: 1,
      metalness: 1,
      // Matte paint: a weak specular, weaker still on the soot (the map's alpha), so the body
      // does not mirror the sky like a polished tube.
      specularIntensity: 0.34,
      specularIntensityMap: skinOrm,
      envMapIntensity: 1.2,
    }),
  )
  // Close up (a free camera 8 m off the body) the baked skin, about 1 cm a texel, magnifies into
  // soft streaks: a fine procedural layer (paint grain, soot flecks and fine runs, 0.6-1.6 cm)
  // takes over once a pixel covers less than about 2 cm, and fades out further away.
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.skinSize = { value: new T.Vector2(CIRCUMFERENCE, TANK_LENGTH) }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec2 skinSize;\n${NOISE_GLSL}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
#ifdef USE_MAP
  vec2 skinM = vMapUv * skinSize;
  float skinFw = max(length(fwidth(skinM)), 1e-5);
  float skinNear = 1.0 - smoothstep(0.006, 0.022, skinFw);
  float skinN = 0.55 * rlNoise2(skinM * vec2(60.0, 22.0)) + 0.45 * rlNoise2(skinM * vec2(160.0, 70.0));
  float skinDark = 1.0 - smoothstep(0.08, 0.2, dot(diffuseColor.rgb, vec3(0.333)));
  // Paint: a faint grain; soot: flecks and fine vertical runs, lighter and darker.
  float skinRuns = rlNoise2(skinM * vec2(90.0, 3.0));
  diffuseColor.rgb *= mix(1.0, mix(0.93 + 0.14 * skinN, 0.7 + 0.55 * skinN + 0.25 * (skinRuns - 0.5), skinDark), skinNear);
#endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
#ifdef USE_MAP
  roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.88 + 0.24 * skinN, skinNear), 0.04, 1.0);
#endif`,
      )
  }
  skin.customProgramCacheKey = () => 'rl-skin-detail'
  const interstage = keep(
    new T.MeshPhysicalMaterial({
      map: interAlbedo,
      roughnessMap: interOrm,
      metalnessMap: interOrm,
      normalMap: twill,
      normalScale: new T.Vector2(0.6, 0.6),
      roughness: 1,
      metalness: 1,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35,
      envMapIntensity: 1.4,
    }),
  )
  const interstageInside = keep(new T.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.8, side: T.BackSide }))
  const tankDome = keep(new T.MeshStandardMaterial({ color: '#8d8c88', roughness: 0.5, metalness: 0.6 }))
  // Dark burnt titanium: part metal, rough, little of the sky in it (the blue of C1 was the sky
  // reflected in thin webs).
  const titanium = keep(new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.55, envMapIntensity: 0.55 }))
  const darkMetal = keep(new T.MeshStandardMaterial({ color: '#2c2d2f', metalness: 0.8, roughness: 0.5 }))
  const nozzleOuter = keep(new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.55 }))
  const nozzleInner = keep(new T.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.5, side: T.BackSide }))
  const nozzleInnerLit = keep(
    new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 1,
      roughness: 0.5,
      side: T.BackSide,
      emissive: new T.Color(1, 0.6, 0.3),
      emissiveIntensity: 0,
    }),
  )
  // The lit wall glows most near the throat (attribute `glow`).
  nozzleInnerLit.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGlow;')
  }
  nozzleInnerLit.customProgramCacheKey = () => 'rl-nozzle-glow'
  const boot = keep(new T.MeshStandardMaterial({ color: '#3a3836', roughness: 0.9, metalness: 0 }))
  const shield = keep(new T.MeshStandardMaterial({ map: shieldAlbedo, roughnessMap: shieldOrm, roughness: 1, metalness: 0.05, side: T.DoubleSide }))
  const [legWeave] = bakeTextures(renderer, { width: 128, height: 128, outputs: 1, shader: TWILL_BAKE, anisotropy }).map(keep)
  legWeave.wrapS = T.RepeatWrapping
  legWeave.wrapT = T.RepeatWrapping
  legWeave.repeat.set(12, 90)
  // Black carbon fibre under a clear coat: dark, but it catches the sky and the flame in a neutral
  // sheen (the coat's highlight is white, so the low sun does not turn it bronze).
  const leg = keep(
    new T.MeshPhysicalMaterial({
      map: legAlbedo,
      roughnessMap: legOrm,
      normalMap: legWeave,
      normalScale: new T.Vector2(0.12, 0.12),
      roughness: 1,
      metalness: 0,
      specularIntensity: 0.3,
      clearcoat: 0.3,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1,
    }),
  )
  // Pusher: a dark grey cylinder over most of its length, a short, dull steel rod out of it.
  const steel = keep(new T.MeshStandardMaterial({ color: '#6f7275', metalness: 1, roughness: 0.42 }))
  const cylinderPaint = keep(new T.MeshStandardMaterial({ color: '#3a3c3f', metalness: 0.3, roughness: 0.55 }))
  const padPaint = keep(new T.MeshStandardMaterial({ color: '#1d1e20', metalness: 0.2, roughness: 0.7 }))
  const pod = keep(new T.MeshStandardMaterial({ color: '#d9d8d2', metalness: 0.1, roughness: 0.5 }))

  // --- Geometry
  const group = new T.Group()
  group.name = 'rocket-booster'
  const mesh = (geometry: T.BufferGeometry, material: T.Material, parent: T.Object3D = group) => {
    keep(geometry)
    const m = new T.Mesh(geometry, material)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  const barrel = new T.CylinderGeometry(R, R, TANK_LENGTH, radial, 1, true).translate(0, ENGINE_BAY + TANK_LENGTH / 2, 0)
  mesh(barrel, skin)
  mesh(raceway(), skin)
  const inter = new T.CylinderGeometry(R + 0.004, R + 0.004, BOOSTER_LENGTH - INTERSTAGE_BOTTOM, radial, 1, true).translate(
    0,
    (INTERSTAGE_BOTTOM + BOOSTER_LENGTH) / 2,
    0,
  )
  mesh(inter, interstage)
  mesh(inter.clone(), interstageInside)
  mesh(new T.TorusGeometry(R - 0.03, 0.05, 8, radial).rotateX(Math.PI / 2).translate(0, BOOSTER_LENGTH, 0), darkMetal)
  mesh(new T.TorusGeometry(R + 0.012, 0.022, 6, radial).rotateX(Math.PI / 2).translate(0, INTERSTAGE_BOTTOM, 0), darkMetal)
  mesh(
    new T.SphereGeometry(R - 0.02, radial / 2, 12, 0, TAU, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, INTERSTAGE_BOTTOM + 0.25, 0),
    tankDome,
  )
  // Engine-section skirt lip.
  mesh(new T.TorusGeometry(R - 0.01, 0.035, 8, radial).rotateX(Math.PI / 2).translate(0, ENGINE_BAY, 0), darkMetal)
  mesh(heatShieldGeometry(), shield)

  const nozzles = nozzleGeometries(high ? 48 : 28)
  keep(nozzles.outer)
  keep(nozzles.inner)
  const bootGeom = keep(bootGeometry(high ? 40 : 24))
  const innerMeshes: Array<T.Mesh> = []
  ENGINE_POSITIONS.forEach(([x, z], index) => {
    const engine = new T.Group()
    engine.position.set(x, 0, z)
    group.add(engine)
    const outer = new T.Mesh(nozzles.outer, nozzleOuter)
    outer.castShadow = true
    outer.receiveShadow = true
    const inner = new T.Mesh(nozzles.inner, nozzleInner)
    inner.receiveShadow = true
    const b = new T.Mesh(bootGeom, boot)
    b.receiveShadow = true
    engine.add(outer, inner, b)
    innerMeshes[index] = inner
  })
  const ggGeom = keep(ggPipeGeometry(high ? 10 : 6))
  GG_PIPES.forEach((pipe) => {
    const m = new T.Mesh(ggGeom, darkMetal)
    m.position.set(pipe.x, 0, pipe.z)
    m.rotation.y = pipe.yaw
    m.castShadow = true
    group.add(m)
  })

  // Grid fins: station group → hinge → fold → deflect → fin.
  const finGeom = keep(gridFinGeometry(quality))
  const housingGeom = keep(finHousingGeometry())
  const folds: Array<T.Group> = []
  const deflects: Array<T.Group> = []
  STATIONS.forEach((angle) => {
    const station = new T.Group()
    station.rotation.y = Math.PI / 2 - angle
    group.add(station)
    const housing = new T.Mesh(housingGeom, darkMetal)
    housing.position.set(0, GRID_FIN.hingeHeight, R + 0.12)
    housing.castShadow = true
    housing.receiveShadow = true
    station.add(housing)
    // Fin local axes: X = radial out (span), Y = body axis, Z = tangential. The station group
    // points local +Z radially, so turn the hinge so its +X is the station's +Z.
    const hinge = new T.Group()
    hinge.position.set(0, GRID_FIN.hingeHeight, GRID_FIN.hingeRadius + 0.18)
    hinge.rotation.y = -Math.PI / 2
    station.add(hinge)
    const fold = new T.Group()
    hinge.add(fold)
    const deflect = new T.Group()
    fold.add(deflect)
    const fin = new T.Mesh(finGeom, titanium)
    fin.castShadow = true
    fin.receiveShadow = true
    deflect.add(fin)
    folds.push(fold)
    deflects.push(deflect)
  })

  // Cold-gas thruster pods.
  const podGeom = keep(coldGasPodGeometry())
  for (const angle of COLD_GAS.stations) {
    const station = new T.Group()
    station.rotation.y = Math.PI / 2 - angle
    const m = new T.Mesh(podGeom, pod)
    m.position.set(0, COLD_GAS.height, R)
    m.castShadow = true
    station.add(m)
    group.add(station)
  }

  // Legs: station group → hinge pivot (rotation about local X) → beam and pad.
  const legGeom = keep(legGeometry())
  const padGeom = keep(footPadGeometry())
  const hingeGeom = keep(hingeGeometry())
  const tubeGeom = keep(new T.CylinderGeometry(0.13, 0.13, 1, high ? 16 : 10).translate(0, 0.5, 0))
  const rodGeom = keep(new T.CylinderGeometry(0.08, 0.08, 1, high ? 14 : 8).translate(0, 0.5, 0))
  const pivots: Array<T.Group> = []
  const pads: Array<T.Mesh> = []
  const struts: Array<{ tube: T.Mesh; rod: T.Mesh; body: T.Vector3; station: T.Group }> = []
  STATIONS.forEach((angle) => {
    const station = new T.Group()
    station.rotation.y = Math.PI / 2 - angle
    group.add(station)
    const hinge = new T.Mesh(hingeGeom, darkMetal)
    hinge.position.set(0, LEG.hingeHeight, LEG.hingeRadius)
    hinge.castShadow = true
    station.add(hinge)
    const pivot = new T.Group()
    pivot.position.set(0, LEG.hingeHeight, LEG.hingeRadius)
    station.add(pivot)
    const beam = new T.Mesh(legGeom, leg)
    beam.castShadow = true
    beam.receiveShadow = true
    pivot.add(beam)
    const pad = new T.Mesh(padGeom, padPaint)
    pad.position.set(0, LEG.length + 0.05, 0.05)
    pad.castShadow = true
    pivot.add(pad)
    pivots.push(pivot)
    pads.push(pad)
    // Pusher: outer tube from the body pivot, inner rod from the leg.
    const tube = new T.Mesh(tubeGeom, cylinderPaint)
    const rod = new T.Mesh(rodGeom, steel)
    tube.castShadow = true
    rod.castShadow = true
    station.add(tube, rod)
    const bodyMount = new T.Mesh(new T.BoxGeometry(0.4, 0.34, 0.22), darkMetal)
    keep(bodyMount.geometry)
    bodyMount.position.set(0, LEG.strutBodyHeight, R + 0.06)
    station.add(bodyMount)
    struts.push({ tube, rod, body: new T.Vector3(0, LEG.strutBodyHeight, R + 0.12), station })
  })

  const scratch = { a: new T.Vector3(), b: new T.Vector3(), d: new T.Vector3(), up: new T.Vector3(0, 1, 0), q: new T.Quaternion() }

  function update(pose: BoosterPose) {
    const fold = (1 - Math.min(1, Math.max(0, pose.gridFins))) * (Math.PI / 2)
    folds.forEach((f, i) => {
      f.rotation.z = fold
      deflects[i].rotation.x = (pose.finDeflection[i] ?? 0) * Math.min(1, pose.gridFins)
    })
    const deploy = Math.min(1, Math.max(0, pose.legs))
    const theta = LEG.deployAngle * deploy
    pivots.forEach((pivot, i) => {
      pivot.rotation.x = theta
      // Pad turns from flat against the body to flat on the deck.
      const padTurn = (LEG.deployAngle + Math.PI / 6) * Math.min(1, Math.max(0, (deploy - 0.35) / 0.65))
      pads[i].rotation.x = padTurn
      // Pusher between the body mount and the leg attach point, in station coordinates.
      const s = struts[i]
      const along = LEG.length * LEG.strutLegShare
      // Leg point: hinge + rotate((0, along, -0.16)) about X by theta.
      const c = Math.cos(theta)
      const sn = Math.sin(theta)
      const ly = along * c - -0.16 * sn
      const lz = along * sn + -0.16 * c
      scratch.a.set(0, LEG.hingeHeight + ly, LEG.hingeRadius + lz)
      scratch.b.copy(s.body)
      scratch.d.subVectors(scratch.a, scratch.b)
      const length = scratch.d.length()
      scratch.d.normalize()
      scratch.q.setFromUnitVectors(scratch.up, scratch.d)
      const tubeLength = length * 0.78
      s.tube.position.copy(scratch.b)
      s.tube.quaternion.copy(scratch.q)
      s.tube.scale.set(1, tubeLength, 1)
      s.rod.position.copy(scratch.a)
      s.rod.quaternion.setFromUnitVectors(scratch.up, scratch.d.clone().negate())
      s.rod.scale.set(1, Math.max(0.2, length - tubeLength + 0.25), 1)
    })
    const lit = new Set(pose.firing)
    innerMeshes.forEach((inner, index) => {
      const firing = lit.has(index)
      inner.material = firing ? nozzleInnerLit : nozzleInner
    })
    const flicker = 0.9 + 0.1 * Math.sin(pose.time * 61.0) * Math.sin(pose.time * 23.0)
    nozzleInnerLit.emissiveIntensity = pose.firing.length ? 9 * pose.throttle * flicker : 0
  }

  return {
    group,
    update,
    materials: { skin, interstage, titanium, nozzleInnerLit },
    dispose() {
      disposables.forEach((item) => item.dispose())
    },
  }
}

export type Booster = ReturnType<typeof buildBooster>
