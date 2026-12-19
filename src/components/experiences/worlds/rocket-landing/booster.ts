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
const TANK_LENGTH = INTERSTAGE_BOTTOM - ENGINE_BAY
const CIRCUMFERENCE = TAU * R
/** Top of the nozzle bell (where it meets the boot), m above the exit plane. */
const BELL_TOP = ENGINE_BAY - 0.22
const THROAT_RADIUS = 0.28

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

void bake(vec2 uv, out vec4 c[3]) {
  vec2 m = uv * sizeM;
  float y = baseY + m.y;
  float x = m.x;
  vec4 mk = texture(marks, uv);

  vec3 paint = vec3(0.74, 0.745, 0.735) * (0.975 + 0.035 * rlNoise2(m * 2.3));
  paint = mix(paint, vec3(0.022, 0.022, 0.024), mk.r);
  paint = mix(paint, vec3(0.55, 0.12, 0.08), mk.g);

  // Re-entry soot: the entry-burn plume wraps the stage. Heavier low down, on one side, and in a
  // band under the interstage; streaked along the flow. Older flights leave a grey film.
  float side = 0.5 + 0.5 * cos(6.2831853 * (uv.x - 0.30));
  float low = smoothstep(34.0, 2.5, y);
  float band = smoothstep(35.0, 40.2, y) * 0.45;
  // Mottled film rather than stripes: warped, mostly isotropic blotches, slightly drawn out
  // along the flow, plus sparse thin runs.
  vec2 warp = vec2(rlFbm2(m * 0.3 + 3.0, 4), rlFbm2(m * 0.3 + 9.0, 4)) - 0.5;
  float mottled = rlFbm2(m * vec2(0.62, 0.3) + warp * 3.0, 5);
  float streaks = rlFbm2(vec2(x * 6.5 + warp.x * 7.0, y * 0.14), 4);
  float fine = rlFbm2(vec2(x * 16.0 + warp.y * 9.0, y * 0.5) + 13.0, 4);
  float blotch = rlFbm2(vec2(x, y) * 0.28 + 5.0, 5);
  float cover = (0.1 + 0.72 * low + band) * (0.5 + 0.5 * side);
  float soot = smoothstep(0.22, 0.78, cover + 0.62 * (mottled - 0.5) + 0.3 * (blotch - 0.5) + 0.18 * (streaks - 0.5));
  soot = max(soot, smoothstep(0.68, 0.9, fine) * cover * 0.6);
  // Paint under the raceway and in weld grooves holds more soot.
  float film = smoothstep(0.28, 0.72, rlFbm2(vec2(x * 1.6, y * 0.07) + 31.0, 4)) * (0.2 + 0.55 * low);
  vec3 grime = vec3(0.34, 0.32, 0.295);
  vec3 sootDark = vec3(0.026, 0.024, 0.022);
  vec3 sootBrown = vec3(0.085, 0.064, 0.048);
  vec3 albedo = mix(paint, grime, film * 0.6);
  vec3 sootColor = mix(sootBrown, sootDark, smoothstep(0.3, 0.85, soot + 0.22 * fine));
  albedo = mix(albedo, sootColor, soot * 0.96);
  // Thin clean runs where the flow scrubbed the soot off.
  float runs = smoothstep(0.78, 0.95, rlNoise2(vec2(x * 7.0, y * 0.05 + 3.0))) * soot * 0.35;
  albedo = mix(albedo, grime * 1.2, runs);

  float rough = mix(0.38, 0.84, soot) + 0.06 * (fine - 0.5) + film * 0.08;

  float h0 = heightAt(m);
  float hx = heightAt(m + vec2(texel.x, 0.0));
  float hy = heightAt(m + vec2(0.0, texel.y));
  vec3 n = normalize(vec3(-(hx - h0) / texel.x, -(hy - h0) / texel.y, 1.0));
  c[0] = vec4(albedo, 1.0);
  c[1] = vec4(1.0, clamp(rough, 0.05, 1.0), 0.0, 1.0);
  c[2] = vec4(n * 0.5 + 0.5, 1.0);
}
`

const INTERSTAGE_BAKE = /* glsl */ `
uniform vec2 sizeM;
void bake(vec2 uv, out vec4 c[2]) {
  vec2 m = uv * sizeM;
  float panel = floor(m.x / (sizeM.x / 8.0));
  vec3 carbon = vec3(0.016, 0.016, 0.018) * (0.85 + 0.3 * rlHash12(vec2(panel, 3.0)));
  float seam = exp(-pow((fract(m.x / (sizeM.x / 8.0)) - 0.0) / 0.004, 2.0)) + exp(-pow((fract(m.x / (sizeM.x / 8.0)) - 1.0) / 0.004, 2.0));
  float bolts = 0.0;
  for (int i = 0; i < 2; i++) {
    float yb = i == 0 ? 0.09 : sizeM.y - 0.09;
    float d = length(vec2((fract(m.x / 0.14) - 0.5) * 0.14, m.y - yb));
    bolts = max(bolts, smoothstep(0.018, 0.011, d));
  }
  // Heat haze and soot: browner low down, scuffs.
  float haze = smoothstep(2.5, 0.0, m.y) * 0.5 + 0.18 * rlFbm2(m * vec2(1.2, 0.6), 5);
  vec3 albedo = mix(carbon, vec3(0.06, 0.052, 0.046), clamp(haze, 0.0, 1.0) * 0.6);
  albedo = mix(albedo, vec3(0.010), seam * 0.8);
  albedo = mix(albedo, vec3(0.32, 0.32, 0.33), bolts);
  float scuff = smoothstep(0.8, 0.95, rlFbm2(m * vec2(6.0, 2.0) + 9.0, 4));
  albedo = mix(albedo, vec3(0.05, 0.048, 0.046), scuff * 0.5);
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
  vec2 m = uv * vec2(1.0, 8.5);
  vec3 carbon = vec3(0.01, 0.01, 0.011);
  float dust = smoothstep(0.4, 0.85, rlFbm2(vec2(m.x * 6.0, m.y * 0.5), 5)) * (0.35 + 0.65 * smoothstep(8.5, 1.0, m.y));
  float edge = smoothstep(0.42, 0.5, abs(uv.x - 0.5));
  vec3 albedo = mix(carbon, vec3(0.075, 0.07, 0.066), dust * 0.6 + edge * 0.3);
  c[0] = vec4(albedo, 1.0);
  c[1] = vec4(1.0, 0.78 + dust * 0.15, 0.0, 1.0);
}
`

const SHIELD_BAKE = /* glsl */ `
void bake(vec2 uv, out vec4 c[2]) {
  vec2 p = uv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float tiles = smoothstep(0.02, 0.0, abs(fract(a * 24.0 / 6.2831853) - 0.5) - 0.48) + smoothstep(0.015, 0.0, abs(fract(r * 9.0) - 0.5) - 0.485);
  float burn = rlFbm2(p * 4.0, 5);
  vec3 base = mix(vec3(0.09, 0.085, 0.08), vec3(0.025, 0.022, 0.02), smoothstep(0.3, 0.7, burn));
  base = mix(base, vec3(0.2, 0.19, 0.18), smoothstep(0.7, 0.9, rlFbm2(p * 11.0 + 4.0, 3)) * 0.5);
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
    ctx.fillRect(rollX + (i % 2) * 0.42, topY(14.2 - i * 0.42), 0.42, 0.42)
  }
  // A thin roll line down the barrel opposite the raceway.
  ctx.fillStyle = black
  ctx.fillRect(stationU(Math.PI) * CIRCUMFERENCE - 0.02, topY(33.5), 0.04, 27)
  // Serial: TM-1, reading up the body (where a logo might be on a real vehicle).
  const serialX = stationU((200 * Math.PI) / 180) * CIRCUMFERENCE - 0.9
  ctx.save()
  ctx.translate(serialX, topY(22.5))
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

function bellProfile(segments = 22): Array<T.Vector2> {
  const points: Array<T.Vector2> = []
  for (let i = 0; i <= segments; i++) {
    const s = i / segments
    const y = BELL_TOP * (1 - s)
    const r = THROAT_RADIUS + (NOZZLE_EXIT_RADIUS - THROAT_RADIUS) * (1 - (1 - s) ** 2.2)
    points.push(new T.Vector2(r, y))
  }
  // Bottom to top, so the lathe's front faces point outward.
  return points.reverse()
}

function nozzleGeometries(radial: number) {
  const outer = new T.LatheGeometry(bellProfile(), radial)
  const inner = new T.LatheGeometry(
    bellProfile().map((p) => new T.Vector2(p.x - 0.012, p.y)),
    radial,
  )
  const lip = new T.TorusGeometry(NOZZLE_EXIT_RADIUS - 0.004, 0.018, 8, radial).rotateX(Math.PI / 2)
  const stiffener = new T.TorusGeometry(NOZZLE_EXIT_RADIUS - 0.03, 0.022, 8, radial).rotateX(Math.PI / 2).translate(0, 0.32, 0)
  const ring2 = new T.TorusGeometry(THROAT_RADIUS + 0.09, 0.03, 8, radial).rotateX(Math.PI / 2).translate(0, BELL_TOP * 0.72, 0)
  const outerAll = mergeGeometries([outer, lip, stiffener, ring2])
  ;[outer, lip, stiffener, ring2].forEach((g) => g.dispose())
  // A disc just inside the exit for the glow of a lit engine.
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
  const tube = new T.TubeGeometry(curve, 16, 0.075, radialSegments, false)
  const flange = new T.TorusGeometry(0.078, 0.014, 6, radialSegments).rotateX(Math.PI / 2).translate(0, 0.3, 0.12)
  const merged = mergeGeometries([tube, flange])
  tube.dispose()
  flange.dispose()
  return merged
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
  // Diagonal lattice at ±45°, clipped to the frame.
  const pitch = quality === 'high' ? 0.115 : 0.16
  const web = quality === 'high' ? 0.009 : 0.016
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
      const bar = new T.BoxGeometry(length, webDepth, web)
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
    const out = Math.min(1, Math.max(0, (x - x0) / span))
    const n = 0.5 + 0.5 * Math.sin(x * 9.1 + z * 7.3) * Math.cos(z * 5.7 - x * 3.1)
    const burn = 0.35 + 0.45 * out + 0.15 * n - 0.12 * Math.sign(y)
    colors[i * 3] = 0.34 - 0.2 * burn
    colors[i * 3 + 1] = 0.335 - 0.2 * burn
    colors[i * 3 + 2] = 0.34 - 0.18 * burn + 0.025 * n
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

/** A tapered leg beam: local +Y along the leg from the hinge, +Z outward when stowed. */
function legGeometry() {
  const L = LEG.length
  const geometry = new T.BoxGeometry(1, L, 1, 2, 24, 2).translate(0, L / 2, 0)
  const pos = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / L
    const width = 0.86 - 0.36 * t
    const thick = 0.44 - 0.2 * t
    const x = pos.getX(i)
    const z = pos.getZ(i)
    // Outer face (z > 0) rounded like the body it lies against.
    const bulge = z > 0 ? 0.06 * (1 - (2 * x) ** 2) : 0
    pos.setXYZ(i, x * width, pos.getY(i), z * thick + bulge + 0.02)
    uv.setXY(i, x + 0.5, t)
  }
  geometry.computeVertexNormals()
  const foot = new T.BoxGeometry(0.5, 0.5, 0.32).translate(0, L - 0.1, 0.0)
  const merged = mergeGeometries([geometry.toNonIndexed(), foot.toNonIndexed()])
  geometry.dispose()
  foot.dispose()
  return merged
}

function footPadGeometry() {
  // Disc whose rest normal is +Z (flat against the body when stowed).
  const pad = new T.CylinderGeometry(0.5, 0.56, 0.12, 28).rotateX(Math.PI / 2)
  const ball = new T.SphereGeometry(0.16, 16, 12).translate(0, 0, -0.12)
  const merged = mergeGeometries([pad.toNonIndexed(), ball.toNonIndexed()])
  pad.dispose()
  ball.dispose()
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
    },
    anisotropy,
    colorSpaceSRGB: [true, false, false],
  }).map(keep)
  const [interAlbedo, interOrm] = bakeTextures(renderer, {
    width: high ? 1024 : 512,
    height: high ? 512 : 256,
    outputs: 2,
    shader: INTERSTAGE_BAKE,
    uniforms: { sizeM: { value: new T.Vector2(CIRCUMFERENCE, BOOSTER_LENGTH - INTERSTAGE_BOTTOM) } },
    anisotropy,
    colorSpaceSRGB: [true, false],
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
    colorSpaceSRGB: [true, false],
  }).map(keep)
  const [shieldAlbedo, shieldOrm] = bakeTextures(renderer, {
    width: 512,
    height: 512,
    outputs: 2,
    shader: SHIELD_BAKE,
    anisotropy,
    colorSpaceSRGB: [true, false],
  }).map(keep)

  // --- Materials
  const skin = keep(
    new T.MeshStandardMaterial({
      map: skinAlbedo,
      roughnessMap: skinOrm,
      metalnessMap: skinOrm,
      normalMap: skinNormal,
      roughness: 1,
      metalness: 1,
    }),
  )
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
    }),
  )
  const interstageInside = keep(new T.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.8, side: T.BackSide }))
  const tankDome = keep(new T.MeshStandardMaterial({ color: '#8d8c88', roughness: 0.5, metalness: 0.6 }))
  const titanium = keep(new T.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.52 }))
  const darkMetal = keep(new T.MeshStandardMaterial({ color: '#3a3b3d', metalness: 0.8, roughness: 0.45 }))
  const nozzleOuter = keep(new T.MeshStandardMaterial({ color: '#232325', metalness: 0.85, roughness: 0.48 }))
  const nozzleInner = keep(
    new T.MeshStandardMaterial({ color: '#7a4a33', metalness: 1, roughness: 0.42, side: T.BackSide }),
  )
  const nozzleInnerLit = keep(
    new T.MeshStandardMaterial({
      color: '#7a4a33',
      metalness: 1,
      roughness: 0.42,
      side: T.BackSide,
      emissive: new T.Color(1, 0.62, 0.32),
      emissiveIntensity: 0,
    }),
  )
  const boot = keep(new T.MeshStandardMaterial({ color: '#4a4846', roughness: 0.9, metalness: 0 }))
  const shield = keep(new T.MeshStandardMaterial({ map: shieldAlbedo, roughnessMap: shieldOrm, roughness: 1, metalness: 0.05, side: T.DoubleSide }))
  const legDebug = typeof window !== 'undefined' && window.location.search.includes('legdebug')
  const leg = keep(
    new T.MeshStandardMaterial({ map: legDebug ? null : legAlbedo, color: legDebug ? '#151515' : '#ffffff', roughnessMap: legOrm, roughness: 1, metalness: 0 }),
  )
  const steel = keep(new T.MeshStandardMaterial({ color: '#b9bcc0', metalness: 1, roughness: 0.22 }))
  const cylinderPaint = keep(new T.MeshStandardMaterial({ color: '#2a2b2d', metalness: 0.3, roughness: 0.5 }))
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
  const tubeGeom = keep(new T.CylinderGeometry(0.11, 0.11, 1, high ? 16 : 10).translate(0, 0.5, 0))
  const rodGeom = keep(new T.CylinderGeometry(0.07, 0.07, 1, high ? 14 : 8).translate(0, 0.5, 0))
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
    const pad = new T.Mesh(padGeom, darkMetal)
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
      const tubeLength = Math.min(length * 0.62, 3.1)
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
