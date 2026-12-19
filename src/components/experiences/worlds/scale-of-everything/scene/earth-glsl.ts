/**
 * One surface function for the Earth sphere and the ground patch (GLSL, needs FRAG_HEAD).
 *
 * - `earthAlbedo(dir)` (rgb + land fraction): the planet's average look (oceans and land from 3D noise on the unit
 *   sphere, land guaranteed around HOME). Both meshes evaluate it at the same physical
 *   direction, so the patch and the sphere agree to the colour.
 * - `groundDetail(pM, fw)`: field mosaic → plots → patches → tufts → blades, as octaves in
 *   metres on the tangent plane at the ground origin (pM relative to the person). Each octave
 *   is weighted by its projected size (detailWeight): below ~1.5 px it merges into the
 *   average. The sphere evaluates the same octaves around HOME, so there is no texture
 *   island and no patch outline: the handover between the two meshes is invisible.
 */
import { R_EARTH_M } from '../engine/spike-graph'
import { EARTH_IMAGERY_GLSL, S2_LEVELS } from './cosmic/earth-imagery'

export const EARTH_GLSL = /* glsl */ `
${EARTH_IMAGERY_GLSL}
uniform vec3 uHome;
uniform vec3 uHomeEast;
uniform vec3 uHomeNorth;
uniform vec2 uPersonM;
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), u.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), u.x), u.y);
  float b = mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), u.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), u.x), u.y);
  return mix(a, b, u.z);
}
// rgb: average albedo; a: land fraction (detail lives on land). Procedural stand-in, used
// until the NASA imagery has loaded (earthAlbedo below fades from this to the imagery).
vec4 earthAlbedoProcedural(vec3 dir) {
  vec3 q = dir * 2.3 + vec3(11.7, 3.1, 7.9);
  float n = 0.55 * vnoise3(q) + 0.27 * vnoise3(q * 2.03 + 5.1) + 0.13 * vnoise3(q * 4.1 + 1.7) + 0.05 * vnoise3(q * 8.3);
  // Land around HOME (a continent, not an island: wide and soft).
  float home = exp(-dot(dir - uHome, dir - uHome) / 0.08);
  float land = smoothstep(0.47, 0.53, n + 0.35 * home);
  vec3 ocean = mix(vec3(0.012, 0.03, 0.065), vec3(0.02, 0.05, 0.09), vnoise3(q * 3.0));
  float dry = vnoise3(q * 1.7 + 9.0);
  vec3 ground = mix(vec3(0.07, 0.085, 0.04), vec3(0.15, 0.125, 0.075), dry);
  return vec4(mix(ocean, ground, land), land);
}
// The Earth's look at a direction: NASA imagery (scene/cosmic/earth-imagery.ts), with a land
// mask from the imagery itself (open water is dark and blue). The procedural octaves of
// groundDetail are kept only weakly on top of real imagery.
// Near the field, Sentinel-2 at 10–40 m (eiRegional) on the tangent plane; 'enu' is the point's
// (east, north) metres from HOME (the ground patch passes its exact plane coordinates).
vec4 earthAlbedoEnu(vec3 dir, vec2 enu) {
  float fwRad = length(fwidth(dir));
  vec4 proc = earthAlbedoProcedural(dir);
  if (uImageryMix <= 0.0) return proc;
  vec3 img = eiDay(dir, fwRad);
  vec4 reg = eiRegional(enu);
  img = mix(img, reg.rgb, reg.a);
  float lum = dot(img, vec3(0.3, 0.6, 0.1));
  float water = smoothstep(0.0, 0.015, img.b - img.g * 1.02) * (1.0 - smoothstep(0.05, 0.12, lum));
  // a: how much procedural detail goes on top (none of the octaves the imagery already has).
  vec4 real = vec4(img, (1.0 - water) * 0.3 * (1.0 - 0.7 * reg.a));
  return mix(proc, real, uImageryMix);
}
vec4 earthAlbedo(vec3 dir) {
  float up = dot(dir, uHome);
  vec2 enu = up > 0.98 ? vec2(dot(dir, uHomeEast), dot(dir, uHomeNorth)) * (${R_EARTH_M.toFixed(1)} / up) : vec2(1e9);
  return earthAlbedoEnu(dir, enu);
}
// Coverage of the 10 m imagery at a plane point: the procedural octaves above ~10 m step aside.
float regionalCover(vec2 enu) {
  vec2 q = abs(enu) / ${S2_LEVELS[1].halfM.toFixed(1)};
  return uRegionalMix * (1.0 - smoothstep(0.9, 0.99, max(q.x, q.y)));
}
float octave(vec2 p, float size, float amp, float fw) {
  // Each octave turned and shifted by its own amount so the value-noise grids never line up.
  float a = fract(size * 0.6180339) * 6.2831853;
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * (p / size) + vec2(17.3, 5.1) * fract(size * 0.137);
  return (vnoise(q) - 0.5) * amp * detailWeight(size, fw);
}
vec2 groundDetail(vec2 pM, float fw) {
  // Octaves above ~10 m only where no real imagery covers the ground (Sentinel-2 has them).
  float big = 1.0 - regionalCover(pM + uPersonM);
  float v = (octave(pM, 2300.0, 0.55, fw) + octave(pM, 310.0, 0.45, fw) + octave(pM, 41.0, 0.35, fw)) * big
          + octave(pM, 5.7, 0.3, fw) + octave(pM, 0.8, 0.3, fw) + octave(pM, 0.11, 0.35, fw) + octave(pM, 0.016, 0.35, fw);
  float g = (octave(pM + 71.0, 900.0, 0.8, fw) + octave(pM - 13.0, 120.0, 0.6, fw)) * big + octave(pM + 3.1, 1.9, 0.5, fw);
  return vec2(v, g);
}
vec3 groundAlbedo(vec4 base, vec2 d) {
  d *= base.a;
  vec3 tint = vec3(1.0 - 0.25 * d.y, 1.0 + 0.35 * d.y, 1.0 - 0.4 * d.y);
  return base.rgb * tint * (1.0 + d.x);
}
`
