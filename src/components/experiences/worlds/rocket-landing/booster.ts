/**
 * The first stage, built procedurally from public dimensions. Teaching model: no manufacturer
 * marks, only roll alignment and propellant markings.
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
import { batchHardware, plate } from './hardware'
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
  legAngle,
  NOZZLE_EXIT_RADIUS,
  STATIONS,
} from './rocket-geometry'

const FILL = { sky: 0.73, sea: 0.19, rim: 0.41 }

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
  heat?: number
  damage?: number
  stroke?: number
}

export type BoosterQuality = 'high' | 'low'

/**
 * Sky fill and haze rim on the stage (示意, set by eye against backlit photographs of landings):
 * the side away from the low sun reads as blue-grey paint and black soot, about a quarter to a
 * third of the sunlit side, not a black pole; and where the camera looks toward the sun, the
 * sunward edge of the body carries a thin bright rim (the sun's glow in the haze around it).
 * The captured sky alone lights that side with only a few per cent of the sun.
 */
export type StageLight = {
  rlBounce: { value: number }
  rlHeat: { value: number }
  rlInverse: { value: T.Matrix4 }
  rlFillSky: { value: T.Vector3 }
  rlFillSea: { value: T.Vector3 }
  rlRimColor: { value: T.Vector3 }
  rlSunWorld: { value: T.Vector3 }
}

function newStageLight(): StageLight {
  return {
    rlBounce: { value: 0 },
    rlHeat: { value: 0 },
    rlInverse: { value: new T.Matrix4() },
    rlFillSky: { value: new T.Vector3() },
    rlFillSea: { value: new T.Vector3() },
    rlRimColor: { value: new T.Vector3() },
    rlSunWorld: { value: new T.Vector3(0, 1, 0) },
  }
}

/**
 * Add the stage's sky fill and haze rim to a standard or physical material (after any other
 * patch). `fill` scales the fill for this material.
 */
function withStageLight(material: T.MeshStandardMaterial, light: StageLight, rim: boolean, fill = 1) {
  const key = `${rim ? 'rl-stage-light-rim' : 'rl-stage-light'}-${fill}`
  const prior = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    prior(shader, renderer)
    Object.assign(shader.uniforms, light)
    // The base, skirt and tank see the same hot flow even as their local
    // axes turn. Keep the intensity tied to the computed heat proxy.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 rlHull;
        uniform mat4 rlInverse;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        rlHull = ((rlInverse * modelMatrix) * vec4(transformed,1.)).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 rlFillSky;\nuniform vec3 rlFillSea;\nuniform vec3 rlRimColor;\nuniform vec3 rlSunWorld;',
      )
      .replace('#include <emissivemap_pars_fragment>', `#include <emissivemap_pars_fragment>
         varying vec3 rlHull;
         uniform float rlHeat;
         uniform float rlBounce;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (rlHeat>0.) {
          float rlZone = dot(rlHull.xz,vec2(8.21,6.97));
          float rlScorch = .62+.2*sin(rlZone+sin(rlHull.z*15.))
            +.17*cos(rlZone*2.156+rlHull.y*.42);
          float rlHot = rlHeat*rlHeat*exp(-max(rlHull.y-1.,0.)/(3.15+.818*rlScorch));
          totalEmissiveRadiance += rlHot*rlScorch*vec3(2.61,.135*rlHot,.006);
        }`)
      .replace(
        '#include <lights_fragment_begin>',
        `#include <lights_fragment_begin>
  {
    vec3 rlN = inverseTransformDirection(normal, viewMatrix);
    irradiance += mix(rlFillSea, rlFillSky, 0.5 + 0.5 * rlN.y) * ${fill.toFixed(3)};
  }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  {
    vec3 rlN = inverseTransformDirection(normal, viewMatrix);
    vec3 rlToEye = inverseTransformDirection(geometryViewDir, viewMatrix);
    float rlEdge = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 3.0);
    float rlBack = clamp(-dot(rlToEye, rlSunWorld), 0.0, 1.0);
    vec3 rlEast = normalize(vec3(-rlSunWorld.z,0.,rlSunWorld.x));
    float rlSunSide = smoothstep(0.12,1.,dot(rlN,rlEast));
    // A broad blue sky window to port, a much smaller sunlit bank to
    // starboard. Keep the reflected sky separate from the amber rim.
    float port = dot(rlN,rlEast);
    float dome = .57 + .51 * exp(-4.5*(port+.41)*(port+.41));
    reflectedLight.indirectDiffuse *= mix(vec3(.83,.94,1.04)*dome,vec3(1.03,.86,.7),rlSunSide);
    reflectedLight.indirectSpecular += rlRimColor*.025*pow(rlSunSide,4.0);
    // The sun clips one edge in space. Earth throws a broader blue
    // reflection up onto the underside of the interstage and engine bells.
    reflectedLight.indirectSpecular += rlBounce*(.014+rlEdge)
      *(.14+.69*smoothstep(-.21,.93,-rlN.y+.38*port))*vec3(.18,.27,.41);
    reflectedLight.indirectSpecular += rlRimColor * rlEdge * rlBack * rlBack * rlSunSide * ${rim ? '1.0' : '0.0'};
  }`,
      )
  }
  const priorKey = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${priorKey()}|${key}`
}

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

// Value noise round the body, periodic in u (0..1 once round): "cells" lattice cells (a whole
// number) on the circumference, so the pattern has no seam where the texture wraps.
float rlRingNoise(float u, float cells, float seed) {
  float p = u * cells;
  float i = floor(p);
  float f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = rlHash12(vec2(mod(i, cells) + 0.5, seed * 17.31 + 0.5));
  float b = rlHash12(vec2(mod(i + 1.0, cells) + 0.5, seed * 17.31 + 0.5));
  return mix(a, b, f);
}
float rlRingFbm(float u, float cells, float seed) {
  return 0.5 * rlRingNoise(u, cells, seed) + 0.3 * rlRingNoise(u, cells * 2.0, seed + 1.0) + 0.2 * rlRingNoise(u, cells * 4.0, seed + 2.0);
}
// Periodic in u, free along v (lattice units).
float rlRingNoise2(float u, float cells, float v, float seed) {
  float p = u * cells;
  float i = floor(p);
  float f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float j = floor(v);
  float g = fract(v);
  g = g * g * (3.0 - 2.0 * g);
  float i0 = mod(i, cells) + seed * 977.0;
  float i1 = mod(i + 1.0, cells) + seed * 977.0;
  float a = rlHash12(vec2(i0, j) + 0.5);
  float b = rlHash12(vec2(i1, j) + 0.5);
  float c = rlHash12(vec2(i0, j + 1.0) + 0.5);
  float d = rlHash12(vec2(i1, j + 1.0) + 0.5);
  return mix(mix(a, b, f), mix(c, d, f), g);
}

void bake(vec2 uv, out vec4 c[3]) {
  vec2 m = uv * sizeM;
  float y = baseY + m.y;
  float x = m.x;
  vec4 mk = texture(marks, uv);

  // White paint (#E8E8E4); warmth comes from the light, not the material.
  vec3 paint = vec3(0.8, 0.8, 0.78) * (0.97 + 0.04 * rlNoise2(m * 2.3));
  paint = mix(paint, vec3(0.022, 0.022, 0.024), mk.r);
  paint = mix(paint, vec3(0.55, 0.12, 0.08), mk.g);

  // Broad lobes from the flow up the tank, feathered into much narrower,
  // elongated deposits. All frequencies are periodic around the welded shell.
  float u = uv.x;
  float broad = rlRingFbm(u, 7.0, 1.0);
  float lanes = rlRingNoise2(u, 27.0, 0.10*y, 2.0);
  float narrow = rlRingNoise2(u, 90.0, 0.21*y, 7.0);
  float ash = rlRingNoise2(u, 205.0, 1.2*y, 5.0);
  float top = 16.6 + 11.0*(broad-0.5)+6.0*(lanes-0.5)+1.4*(narrow-0.5);
  float yy = y + 1.34*(rlRingNoise2(u, 52., y*3., 34.) - .5);
  float plume = 1.0 - smoothstep(top-5.0,top+6.0,yy);
  float thin = smoothstep(0.56,0.94,0.58*narrow + 0.42*ash);
  float scar = (0.45*lanes+0.30*narrow+0.25*ash);
  float fingers = smoothstep(0.46,0.69,scar)*(1.0-smoothstep(top-2.0,top+17.0,yy));
  float runs = (1.0-smoothstep(16.0,39.5,yy))*thin;
  float soot = clamp(0.59*plume+0.64*fingers + 0.55*runs+0.23*scar,0.0,1.0);
  soot = mix(soot,1.0,0.57*(1.0-smoothstep(4.0,13.0,y)));
  // Soot gathers at the weld seams below the clean paint (a darker line in the fringe).
  float weld = 0.0;
  for (int i = 0; i < 7; i++) {
    float yk = float(i) == 0.0 ? 4.6 : (float(i) == 1.0 ? 10.9 : (float(i) == 2.0 ? 17.1 : (float(i) == 3.0 ? 23.3 : (float(i) == 4.0 ? 28.4 : (float(i) == 5.0 ? 34.6 : 39.9)))));
    weld = max(weld, exp(-pow((y - yk) / 0.05, 2.0)));
  }
  float race = exp(-pow(wrapDist(x, raceX) / 0.35, 2.0));
  soot = max(soot, (0.4 * weld + 0.3 * race) * smoothstep(top + 2.0, top - 1.0, y));
  // The engine section: dense, near black.
  soot = max(soot, smoothstep(3.6, 2.3, y));
  // Leg shadows: clean paint where the legs lay, tapering to a point, the edges a little ragged.
  float legShade = 0.0;
  for (int i = 0; i < 4; i++) {
    float lx = legX[i];
    float tt = clamp((y - legSpan.x) / (legSpan.y - legSpan.x), 0.0, 1.0);
    float halfW = 0.5 * legSpan.z * (1.0 - 0.8 * tt * tt) + 0.03;
    float ragged = 0.06 * (rlRingNoise2(u, 211.0, y * 5.0, 11.0 + float(i)) - 0.5);
    float inside = smoothstep(halfW + 0.03, halfW - 0.05, wrapDist(x, lx) + ragged);
    inside *= smoothstep(legSpan.x - 0.2, legSpan.x + 0.3, y) * smoothstep(legSpan.y + 0.1, legSpan.y - 0.5, y);
    legShade = max(legShade, inside);
  }
  // The stripes are clean paint, not new paint: a light grey film in them.
  soot *= 1.0 - 0.9 * legShade;
  soot = max(soot, legShade * 0.14 * smoothstep(0.3, 0.8, rlRingNoise2(u, 67.0, y * 2.0, 23.0)));
  // The soot's own tone: a dark charcoal (linear about 0.045-0.075), with soft blotches of about
  // 0.5 m and 0.2 m only a little lighter or darker, a faint grain along the flow and flecks where
  // it came away; heavier low down. Every value in these bakes is linear: the render targets are
  // plain RGBA8 and three.js does not decode them.
  float blot = 0.55 * rlRingNoise2(u, 23.0, y * 2.0, 33.0) + 0.45 * rlRingNoise2(u, 53.0, y * 4.6, 34.0);
  float grain = rlRingNoise2(u, 181.0, y * 1.1, 35.0);
  float fleck = smoothstep(0.9, 0.96, rlRingNoise2(u, 331.0, y * 28.0, 14.0));
  float tone = (0.84 + 0.32 * smoothstep(0.2, 0.8, blot)) * (0.94 + 0.12 * grain) * mix(1.25, 0.85, smoothstep(top - 5.0, 3.0, y));
  vec3 sootColor = vec3(0.055, 0.054, 0.054) * tone;
  sootColor = mix(sootColor, vec3(0.16, 0.155, 0.15), fleck * 0.5);
  // Above the soot, a faint grey film in blotches (isotropic: long vertical bands of it read as
  // the reflections of a polished tube).
  float film = smoothstep(20.0, 30.0, y) * smoothstep(0.5, 0.8, rlRingNoise2(u, 13.0, y * 1.1, 13.0)) * (1.0 - legShade);
  vec3 albedo = mix(paint, vec3(0.6, 0.59, 0.57), film * 0.3);
  albedo = mix(albedo, sootColor, soot);
  albedo *= 1.0 - 0.51 * weld - 0.22 * race;

  // Matte paint about 0.55, dry soot about 0.93; the soot also reflects much less (alpha:
  // specular strength).
  float rough = mix(0.56, 0.93, smoothstep(0.08, 0.6, soot)) + film * 0.04 - legShade * 0.03;
  float spec = mix(1.0, 0.22, smoothstep(0.08, 0.6, soot)) * (1.0 - 0.3 * film);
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
  // Carbon panels, narrow dark joints, and a worn lip catching skylight.
  // Square the signed distance explicitly (pow with x < 0 is undefined).
  float panel = floor(uv.x * 8.0);
  float dJoint = (fract(uv.x * 8.0 + 0.5) - 0.5) * sizeM.x * 0.125;
  float seam = exp(-dJoint * dJoint / 0.00015);
  float lip = exp(-(dJoint - 0.021) * (dJoint - 0.021) / 0.00025);
  float grain = rlFbm2(m * vec2(12.0, 0.87), 4);
  vec3 carbon = vec3(0.029, 0.031, 0.035) *
    (0.72 + 0.32 * rlHash12(vec2(panel, 3.0)) + 0.26 * grain);
  float bolts = 0.0;
  for (int i = 0; i < 2; i++) {
    float yb = i == 0 ? 0.09 : sizeM.y - 0.09;
    float d = length(vec2((fract(m.x / 0.14) - 0.5) * 0.14, m.y - yb));
    bolts = max(bolts, 1.0 - smoothstep(0.011, 0.019, d));
  }
  // Heat haze and soot: browner low down, scuffs.
  float haze = (1.0 - smoothstep(0.0, 2.5, m.y)) * 0.5 + 0.18 * rlFbm2(m * vec2(1.2, 0.6), 5);
  vec3 albedo = mix(carbon, vec3(0.047, 0.036, 0.03), clamp(haze, 0.0, 1.0) * 0.6);
  albedo = mix(albedo, vec3(0.005), seam * 0.9);
  albedo += vec3(0.026, 0.028, 0.032) * lip * (0.55 + grain);
  albedo = mix(albedo, vec3(0.32, 0.32, 0.33), bolts);
  float scuff = smoothstep(0.65, 0.91, rlFbm2(m * vec2(6.0, 2.0) + 9.0, 4));
  albedo = mix(albedo, vec3(0.047, 0.045, 0.043), scuff * 0.5);
  // A matte black finish (glossy, it mirrored the warm sky at the onboard camera's grazing angle
  // and read as a tan tube).
  float rough = mix(0.56, 0.8, haze) + scuff * 0.12 - bolts * 0.2 - lip * 0.12;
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
  // Matte: a dull carbon skin, not a lacquered one (glossy legs caught the sky as beige rods).
  c[1] = vec4(1.0, 0.66 + soot * 0.2 + scuff * 0.06, 0.0, 1.0);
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
  // Roll-alignment ladder: alternating black squares low on the barrel.
  const rollX = stationU((200 * Math.PI) / 180) * CIRCUMFERENCE + 1.35
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = black
    ctx.fillRect(rollX + (i % 2) * 0.42, topY(7.2 - i * 0.42), 0.42, 0.42)
  }
  // A thin roll line down the barrel opposite the raceway.
  ctx.fillStyle = black
  ctx.fillRect(stationU(Math.PI) * CIRCUMFERENCE - 0.02, topY(33.5), 0.04, 27)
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
    const theta = Math.atan2(pos.getZ(i), pos.getX(i))
    const scar = Math.sin(7 * theta + 6 * y) * Math.sin(3 * theta - 5 * y)
    const hot = Math.max(0, scar) ** 2 * Math.exp(-(((y - 0.72) / 0.57) ** 2))
    colors[i * 3] += hot * 0.16
    colors[i * 3 + 1] += hot * 0.04
    colors[i * 3 + 2] += hot * 0.009
    // A lit engine glows along the whole bell (the hot gas fills it), most near the throat.
    glow[i] = chamber ? 1 : 0.28 + 0.72 * nearThroat ** 2 + hot * 0.47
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
  const inner = GRID_FIN.root
  const x0 = inner
  const x1 = inner + span
  const z0 = -width / 2
  const z1 = width / 2
  const frame = 0.055
  const webDepth = depth * 0.72
  const add = (g: T.BufferGeometry) => parts.push(g)
  // One continuous rim. Overlapping boxes at the corners shimmer on
  // the close pass. Inset both outlines by the bevel of the extrusion.
  const bevel = 0.009, cut = 0.12
  function outline(inset: number) {
    const a = x0 + inset, b = x1 - inset, w = z1 - inset
    const c = cut - (2 - Math.SQRT2) * inset
    return [
      new T.Vector2(a, -w), new T.Vector2(b - c, -w), new T.Vector2(b, -w + c),
      new T.Vector2(b, w - c), new T.Vector2(b - c, w), new T.Vector2(a, w),
    ]
  }
  const ring = new T.Shape(outline(bevel))
  ring.holes.push(new T.Path(outline(frame - bevel).reverse()))
  const rim = new T.ExtrudeGeometry(ring, {
    depth: depth - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2,
  })
  add(rim.translate(0, 0, bevel - depth / 2).rotateX(Math.PI / 2))
  // Diagonal lattice at ±45°, clipped to the frame: straight walls about a sixth of the cell
  // pitch, so the cells read as a lattice of thick plates (thinner webs read as printed lace).
  const pitch = quality === 'high' ? 0.115 : 0.16
  const web = pitch / 6
  for (const dir of [1, -1]) {
    // A tiny step at the crossing keeps the two lit edges distinct.
    const section = plate(1, webDepth + dir * 0.0015, web, 0.003)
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
      const corner = x1 + z1 - cut - frame * Math.SQRT1_2
      clip(px + pz, dx + dz, -10, corner)
      clip(px - pz, dx - dz, -10, corner)
      const length = tMax - tMin
      if (length < 0.04) continue
      const mid = (tMin + tMax) / 2
      const bar = section.clone().scale(length, 1, 1)
      bar.rotateY(-Math.atan2(dz, dx))
      bar.translate(px + dx * mid, 0, pz + dz * mid)
      add(bar)
    }
    section.dispose()
  }
  // Root fitting and shaft to the hinge.
  add(plate(0.112, depth * 0.68, 0.35, 0.02).translate(inner - 0.046, 0, 0))
  add(new T.CylinderGeometry(0.074, 0.074, inner + 0.055, 20).rotateZ(Math.PI / 2).translate(inner / 2, 0, 0))
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
  parts.forEach((g) => g.dispose())
  // Heat tint as vertex colour: darker and browner toward the outboard edge and the windward face.
  const pos = merged.getAttribute('position')
  const normals = merged.getAttribute('normal')
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    // The lips see the sky, the deep walls of the lattice see each other.
    const out = Math.min(1, Math.max(0, (x - x0) / span))
    const n = 0.5 + 0.5 * Math.sin(x * 9.1 + z * 7.3) * Math.cos(z * 5.7 - x * 3.1)
    const burn = Math.min(1, 0.2 + 0.5 * out + 0.2 * n - 0.1 * Math.sign(y))
    const windward = y < -depth * 0.25 && out > 0.55 ? 1 : 0
    const inCell = x > x0 && Math.abs(y) < depth * 0.4
    const ao = inCell ? 0.46 + 0.54 * Math.abs(normals.getY(i)) : 1
    // Burnt titanium: dark grey, a copper tint on the windward edge and a blue-violet one along
    // the hot outboard frame. 示意
    const grey = (0.21 - 0.098 * burn) * ao
    const temper = out > 0.8 ? 1 : 0
    colors[i * 3] = grey + 0.03 * windward + 0.004 * temper
    colors[i * 3 + 1] = grey * 0.95 + 0.008 * windward + 0.002 * temper
    colors[i * 3 + 2] = grey * 0.92 + 0.004 * windward + 0.02 * temper
  }
  merged.setAttribute('color', new T.BufferAttribute(colors, 3))
  return merged
}

function finHousingGeometry() {
  const parts = [
    plate(0.62, 0.72, 0.3, 0.045).translate(0, 0, -0.04),
    new T.CylinderGeometry(0.139, 0.153, 0.06, 20).rotateX(Math.PI / 2).translate(0, 0, 0.122),
    new T.CylinderGeometry(0.106, 0.111, 0.026, 20).rotateX(Math.PI / 2).translate(0, 0, 0.162),
    plate(0.4, 0.14, 0.42, 0.032).translate(0, -0.42, -0.04),
  ]
  for (const x of [-0.232, 0.232]) {
    for (const y of [-0.27, 0.27]) {
      parts.push(new T.CylinderGeometry(0.025, 0.025, 0.024, 6).rotateX(Math.PI / 2).translate(x, y, 0.118))
    }
  }
  const merged = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return merged
}

function coldGasPodGeometry() {
  const parts: Array<T.BufferGeometry> = [plate(0.56, 0.42, 0.26, 0.034).translate(0, 0, 0.1)]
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
  const L = LEG.length - 0.48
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
  const foot = plate(0.42, 0.42, 0.28).translate(0, L - 0.1, 0.0)
  const merged = mergeGeometries([geometry.toNonIndexed(), foot.toNonIndexed()])
  geometry.dispose()
  foot.dispose()
  return merged
}

function footPadGeometry() {
  // A flat, solid foot about 1 m across and 0.15 m thick (no hole, no ball under it), on a short
  // block to the leg's end. Rest normal +Z (flat against the body when stowed).
  const pad = new T.CylinderGeometry(0.5, 0.53, 0.15, 28).rotateX(Math.PI / 2)
  const block = plate(0.36, 0.64, 0.24).translate(0, -0.19, -0.19)
  const merged = mergeGeometries([pad.toNonIndexed(), block.toNonIndexed()])
  pad.dispose()
  block.dispose()
  return merged
}

function hingeGeometry() {
  const parts = [
    plate(0.12, 0.5, 0.36).translate(-0.38, 0, 0.02),
    plate(0.12, 0.5, 0.36).translate(0.38, 0, 0.02),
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
  const skinW = high ? 1024 : 768
  const skinH = high ? 4096 : 2688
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
      specularIntensity: 0.2,
      specularIntensityMap: skinOrm,
      envMapIntensity: 0.85,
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
  float skinNear = 1.0 - smoothstep(0.009, 0.043, skinFw);
  float skinN = 0.55 * rlNoise2(skinM * vec2(60.0, 22.0)) + 0.45 * rlNoise2(skinM * vec2(160.0, 70.0));
  float skinDark = 1.0 - smoothstep(0.08, 0.2, dot(diffuseColor.rgb, vec3(0.333)));
  // Paint: a faint grain; soot: flecks and fine vertical runs, lighter and darker.
  float skinRuns = rlNoise2(skinM * vec2(90.0, 3.0));
  diffuseColor.rgb *= mix(1.0, mix(0.87 + 0.26 * skinN + .061*(skinRuns-.5), 0.7 + 0.55 * skinN + 0.25 * (skinRuns - 0.5), skinDark), skinNear);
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
      clearcoat: 0.1,
      clearcoatRoughness: 0.55,
      specularIntensity: 0.6,
      envMapIntensity: 1,
    }),
  )
  const interstageInside = keep(new T.MeshStandardMaterial({ color: '#2a3037', roughness: 0.71, metalness: 0.38, side: T.BackSide }))
  const tankDome = keep(new T.MeshStandardMaterial({ color: '#8d8c88', roughness: 0.5, metalness: 0.6 }))
  // Dark burnt titanium: part metal, rough, little of the sky in it (the blue of C1 was the sky
  // reflected in thin webs).
  const titanium = keep(new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.49, envMapIntensity: 1.52 }))
  const darkMetal = keep(new T.MeshStandardMaterial({ color: '#42454a', metalness: 0.68, roughness: 0.52 }))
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
      // Matte: seen along the leg from a low camera, a stronger sheen mirrored the bright sky and
      // the black legs read as light grey planks.
      specularIntensity: 0.06,
      envMapIntensity: 0.5,
    }),
  )
  // Pusher: a dark grey cylinder over most of its length, a short, dull steel rod out of it.
  const steel = keep(new T.MeshStandardMaterial({ color: '#6f7275', metalness: 1, roughness: 0.6 }))
  const cylinderPaint = keep(new T.MeshStandardMaterial({ color: '#3a3c3f', metalness: 0.3, roughness: 0.55 }))
  const padPaint = keep(new T.MeshStandardMaterial({ color: '#1d1e20', metalness: 0.2, roughness: 0.7 }))
  const pod = keep(new T.MeshStandardMaterial({ color:'#8c8d8e', metalness:.45, roughness:.43 }))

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
  mesh(inter.clone().scale(0.979, 1, 0.979), interstageInside)
  // Inner wall and clamping band are visible through the crown on the
  // overhead camera. The rib pattern and release fittings are schematic.
  const rim = BOOSTER_LENGTH
  const collar = (r: number, y: number, tube: number, finish: T.Material) =>
    mesh(new T.TorusGeometry(r, tube, 6, radial).rotateX(Math.PI / 2).translate(0, y, 0), finish)
  collar(R - 0.082, rim - 0.113, 0.036, steel)
  collar(R - 0.089, rim - 0.23, 0.023, cylinderPaint)
  collar(R - 0.071, rim - 1.91, 0.04, darkMetal)
  collar(R - 0.091, rim - 3.8, 0.035, cylinderPaint)
  collar(R - 0.135, INTERSTAGE_BOTTOM + 0.76, 0.056, steel)
  for (let j = 0; j < 24; j++) {
    const az = (j * TAU) / 24
    mesh(new T.CylinderGeometry(0.017, 0.024, 4.82, 6).translate(0, rim - 2.6, R - 0.064).rotateY(az), cylinderPaint)
    mesh(new T.CylinderGeometry(0.028, 0.03, 0.052, 6).translate(0, rim + 0.05, R - 0.04).rotateY(az), steel)
    if (j % 4 === 0) {
      mesh(
        plate(0.15, 1.32, 0.082)
          .translate(0, rim - 0.86, R - 0.113)
          .rotateY(az),
        cylinderPaint,
      )
      mesh(
        plate(0.31, 0.137, 0.21)
          .translate(0, rim - 0.191, R - 0.131)
          .rotateY(az),
        steel,
      )
      mesh(new T.CylinderGeometry(0.037, 0.037, 0.981, 9).translate(0, rim - 0.781, R - 0.191).rotateY(az), steel)
    }
  }
  mesh(new T.CylinderGeometry(0.248, 0.385, 0.16, 24).translate(0, INTERSTAGE_BOTTOM + 1.42, 0), darkMetal)
  collar(0.355, INTERSTAGE_BOTTOM + 1.375, 0.042, steel)
  for (const a of [1.59, 1.72, 4.76]) {
    const line = new T.CatmullRomCurve3([
      new T.Vector3(0, INTERSTAGE_BOTTOM + 1.49, 0.22),
      new T.Vector3(0, INTERSTAGE_BOTTOM + 1.412, 0.95),
      new T.Vector3(0, INTERSTAGE_BOTTOM + 1.22, 1.58),
      new T.Vector3(0, INTERSTAGE_BOTTOM + 1.53, 1.697),
      new T.Vector3(0, rim - 0.68, 1.69),
    ])
    mesh(new T.TubeGeometry(line, 20, 0.044, 7).rotateY(a), steel)
  }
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
    hinge.position.set(0, GRID_FIN.hingeHeight, GRID_FIN.hingeRadius)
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
    m.position.set(0, COLD_GAS.height, R+.017)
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
    const bodyMount = new T.Mesh(plate(0.4, 0.34, 0.22), darkMetal)
    keep(bodyMount.geometry)
    bodyMount.position.set(0, LEG.strutBodyHeight, R + 0.06)
    station.add(bodyMount)
    struts.push({ tube, rod, body: new T.Vector3(0, LEG.strutBodyHeight, R + 0.12), station })
  })

  // Sky fill and haze rim on the body, the interstage, the legs and the metal parts.
  const stageLight = newStageLight()
  // The rim only on the body and the interstage: on thin parts (legs, fins) nearly every pixel is
  // an edge, and the rim turned the black legs tan.
  withStageLight(skin, stageLight, true)
  withStageLight(interstage, stageLight, true, 1.21)
  // A third of the fill on the legs: at full strength the black carbon read as light grey planks
  // from the deck cameras (the photographs: dark legs, lit only by the flame from below).
  withStageLight(leg, stageLight, false, 0.3)
  withStageLight(titanium, stageLight, false, 1.34)
  withStageLight(interstageInside, stageLight, false, 0.53)
  withStageLight(cylinderPaint, stageLight, false, 0.58)
  withStageLight(steel, stageLight, false, 0.61)
  withStageLight(darkMetal, stageLight, false)
  withStageLight(nozzleOuter, stageLight, false)
  withStageLight(padPaint, stageLight, false)
  withStageLight(shield, stageLight, false)

  const scratch = { a: new T.Vector3(), b: new T.Vector3(), d: new T.Vector3(), up: new T.Vector3(0, 1, 0), q: new T.Quaternion() }

  batchHardware(group, new Set<T.Object3D>([
    ...pivots, ...folds, ...innerMeshes,
    ...struts.flatMap(s => [s.tube, s.rod]),
  ]), keep)

  function update(pose: BoosterPose) {
    const fold = (1 - Math.min(1, Math.max(0, pose.gridFins))) * (Math.PI / 2)
    folds.forEach((f, i) => {
      f.rotation.z = fold
      deflects[i].rotation.x = (pose.finDeflection[i] ?? 0) * Math.min(1, pose.gridFins)
    })
    const deploy = Math.min(1, Math.max(0, pose.legs))
    stageLight.rlHeat.value = pose.heat ?? 0
    if (pose.heat) {
      group.updateMatrixWorld()
      stageLight.rlInverse.value.copy(group.matrixWorld).invert()
    }
    const crush = pose.damage ?? 0
    const angle = legAngle(deploy, pose.stroke)
    const padAngle = deploy === 1 ? angle : LEG.deployAngle
    pivots.forEach((pivot, i) => {
      const theta = angle + crush * (i === 2 ? 0.38 : 0.058)
      // Failure buckles the four linkages asymmetrically under a side load.
      pivot.rotation.set(theta, 0, crush * [0.093, -0.117, 0.308, -0.134][i])
      pivot.scale.y = 1 - crush * (i === 0 ? 0.38 : 0.221)
      // Pad turns from flat against the body to flat on the deck.
      const padTurn = (Math.PI / 2 - padAngle) * Math.min(1, Math.max(0, (deploy - 0.35) / 0.65))
      pads[i].rotation.x = padTurn
      pads[i].position.set(0, LEG.length + Math.cos(padAngle) * 0.075, -Math.sin(padAngle) * 0.075)
      // Pusher between the body mount and the leg attach point, in station coordinates.
      const s = struts[i]
      const along = LEG.length * LEG.strutLegShare * pivot.scale.y
      // Leg point: hinge + rotate((0, along, -0.16)) about X by theta.
      const c = Math.cos(theta)
      const sn = Math.sin(theta)
      const lx = -Math.sin(pivot.rotation.z) * along
      const ly = Math.cos(pivot.rotation.z) * along * c - -0.16 * sn
      const lz = Math.cos(pivot.rotation.z) * along * sn + -0.16 * c
      scratch.a.set(lx, LEG.hingeHeight + ly, LEG.hingeRadius + lz)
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
      s.rod.quaternion.setFromUnitVectors(scratch.up, scratch.d.negate())
      s.rod.scale.set(1, Math.max(0.2, length - tubeLength + 0.25), 1)
    })
    innerMeshes.forEach((inner, index) => {
      const firing = pose.firing.includes(index)
      inner.material = firing ? nozzleInnerLit : nozzleInner
    })
    const flicker = 0.9 + 0.1 * Math.sin(pose.time * 61.0) * Math.sin(pose.time * 23.0)
    nozzleInnerLit.emissiveIntensity = pose.firing.length ? 9 * pose.throttle * flicker : 0
  }

  /**
   * Light the stage's shadow side and rim for this frame: toward the sun (world) and the sun's
   * light colour. Fill and rim are fractions of the sun.
   */
  function setLight(sunWorld: T.Vector3, sunColor: T.Color, bounce = 0) {
    stageLight.rlBounce.value = bounce
    const e = (sunColor.r + sunColor.g + sunColor.b) / 3
    stageLight.rlSunWorld.value.copy(sunWorld)
    stageLight.rlFillSky.value.set(0.62, 0.79, 1.0).multiplyScalar(FILL.sky * e)
    stageLight.rlFillSea.value.set(0.32, 0.50, 0.72).multiplyScalar(FILL.sea * e)
    stageLight.rlRimColor.value.set(sunColor.r, sunColor.g, sunColor.b).multiplyScalar(FILL.rim)
  }

  return {
    group,
    deflects,
    update,
    setLight,
    materials: { skin, interstage, titanium, nozzleInnerLit },
    dispose() {
      disposables.forEach((item) => item.dispose())
    },
  }
}

export type Booster = ReturnType<typeof buildBooster>
