/**
 * Real imagery of the Earth for the sphere and the ground patch (one function, so the two
 * meshes agree to the texel where they meet).
 *
 * - Day: NASA Blue Marble Next Generation, October 2004 (the hub's date is mid-October),
 *   8192 × 4096 in two 4096² halves, plus a 540 m inset over East China (20°–40° N,
 *   110°–130° E) from the same mosaic's 500 m tile. Credit: NASA Earth Observatory.
 * - Night: NASA Black Marble 2016 (city lights), 4096 × 2048.
 * - Clouds: NASA Blue Marble clouds (2002 composite, 2048 × 1024, already in the repo).
 *
 * Textures load lazily on first use; until they arrive the procedural average colour is used
 * and the imagery fades in over 0.8 s (a load fade, independent of s). The equirectangular
 * lookups use an explicit level of detail from the pixel footprint, so the longitude seam
 * never picks a wrong mip level.
 */
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three'
import { nodeTransform, type View } from '../../engine/relative'
import type { ScaleGraph } from '../../engine/scale-graph'
import { R_EARTH_M } from '../../engine/spike-graph'
import dayWUrl from '../../assets/cosmic/earth-day-w.webp?url'
import dayEUrl from '../../assets/cosmic/earth-day-e.webp?url'
import insetUrl from '../../assets/cosmic/earth-inset.webp?url'
import nightUrl from '../../assets/cosmic/earth-night.webp?url'
import s2aUrl from '../../assets/cosmic/regional-s2-a.webp?url'
import s2bUrl from '../../assets/cosmic/regional-s2-b.webp?url'

/** NASA Blue Marble clouds, 2048 × 1024 (public/assets/earth-spin-orbit/SOURCES.md). */
const CLOUDS_URL = '/assets/earth-spin-orbit/clouds-nasa-2k.jpg'

export const EARTH_INSET_BOX = { lat0: 20, lat1: 40, lon0: 110, lon1: 130 }
/** Sunlight's scale in linear display units (one exposure for the Earth, the Moon and the ground). */
export const SUN_E = 1.55
/** Sentinel-2 levels on the field's tangent plane (tools/cosmic/make_regional.py). */
export const S2_LEVELS = [{ halfM: 10240 }, { halfM: 40960 }] as const

export const EARTH_IMAGERY_GLSL = /* glsl */ `
uniform sampler2D uDayW;
uniform sampler2D uDayE;
uniform sampler2D uInset;
uniform sampler2D uNight;
uniform sampler2D uClouds;
uniform float uImageryMix;
const float EI_PI = 3.141592653589793;
// lat/lon (radians) of an Earth-fixed unit direction (x: 0° E on the equator, z: north).
vec2 eiLatLon(vec3 d) { return vec2(asin(clamp(d.z, -1.0, 1.0)), atan(d.y, d.x)); }
// Level of detail for an equirectangular map whose texel spans 'texelRad' radians at the
// equator, given the pixel's angular footprint 'fwRad' (radians on the sphere).
float eiLod(float fwRad, float texelRad) { return max(0.0, log2(max(fwRad, 1e-12) / texelRad)); }
vec3 eiDay(vec3 d, float fwRad) {
  vec2 ll = eiLatLon(d);
  float u = (ll.y + EI_PI) / (2.0 * EI_PI);
  float v = (ll.x + 0.5 * EI_PI) / EI_PI;
  float lod = eiLod(fwRad, 2.0 * EI_PI / 8192.0);
  vec3 c = u < 0.5 ? textureLod(uDayW, vec2(u * 2.0, v), lod).rgb : textureLod(uDayE, vec2(u * 2.0 - 1.0, v), lod).rgb;
  // The East China inset (same mosaic at 500 m), feathered over three degrees (a narrow
  // feather showed the inset's edge as blocks in the sea at s ≈ 6).
  float lat = degrees(ll.x);
  float lon = degrees(ll.y);
  vec2 iu = vec2((lon - ${EARTH_INSET_BOX.lon0.toFixed(1)}) / ${(EARTH_INSET_BOX.lon1 - EARTH_INSET_BOX.lon0).toFixed(1)}, (lat - ${EARTH_INSET_BOX.lat0.toFixed(1)}) / ${(EARTH_INSET_BOX.lat1 - EARTH_INSET_BOX.lat0).toFixed(1)});
  vec2 e = min(iu, 1.0 - iu) * 20.0 / 3.0;
  float w = smoothstep(0.0, 1.0, clamp(min(e.x, e.y), 0.0, 1.0));
  if (w > 0.0) {
    float li = eiLod(fwRad, radians(20.0) / 4096.0);
    c = mix(c, textureLod(uInset, iu, li).rgb, w);
  }
  return c;
}
float eiNight(vec3 d, float fwRad) {
  vec2 ll = eiLatLon(d);
  vec2 uv = vec2((ll.y + EI_PI) / (2.0 * EI_PI), (ll.x + 0.5 * EI_PI) / EI_PI);
  return textureLod(uNight, uv, eiLod(fwRad, 2.0 * EI_PI / 4096.0)).r;
}
// ---- Aerial perspective: the light the atmosphere adds between the eye and a surface point,
// and how much of the surface's own light gets through. A uniform shell (top uAtmoTop × R)
// with vertical optical depth uTau; positions in view space (eye at the origin), units of U.
uniform vec3 uEarthC;
uniform float uEarthR;
uniform float uAtmoTop;
uniform vec3 uTau;
vec2 eiHitSphere(vec3 c, float r, vec3 d) {
  float b = dot(c, d);
  float q = dot(c, c) - b * b;
  float h = r * r - q;
  if (h < 0.0) return vec2(1.0, -1.0);
  h = sqrt(h);
  return vec2(b - h, b + h);
}
// Path through the shell along d up to distance tEnd (or to the planet); returns (t0, t1).
vec2 eiShellPath(vec3 d, float tEnd) {
  vec2 ta = eiHitSphere(uEarthC, uEarthR * uAtmoTop, d);
  if (ta.y <= 0.0 || ta.x > ta.y) return vec2(0.0);
  return vec2(max(ta.x, 0.0), min(ta.y, tEnd));
}
vec3 eiScatter(vec3 d, vec2 path, vec3 sunDir, float sunE, out vec3 trans) {
  float len = max(path.y - path.x, 0.0);
  vec3 tau = uTau * len / (uEarthR * (uAtmoTop - 1.0));
  trans = exp(-tau);
  vec3 pm = d * (0.5 * (path.x + path.y)) - uEarthC;
  float mu = dot(normalize(pm), sunDir);
  // Twilight: the air is lit ~2° past the terminator (the scattering is weighted to the lowest
  // ~8 km scale height, not the 60 km shell top, which lit 8° of the night side, C1 review).
  float sun = smoothstep(-0.035, 0.06, mu);
  float cosT = dot(d, sunDir);
  float phase = 0.75 * (1.0 + cosT * cosT);
  return (1.0 - trans) * phase * sun * sunE * 0.16;
}
// Sunlight on the ground (shared by the sphere and the patch): Lambert with a soft terminator.
const float EI_SUN_E = ${SUN_E.toFixed(3)};
vec3 eiSurfaceLight(vec3 albedo, vec3 n, vec3 sunDir) {
  float mu = dot(n, sunDir);
  float lit = smoothstep(-0.02, 0.06, mu) * max(mu, 0.0) + 0.012 * smoothstep(-0.12, 0.02, mu);
  return albedo * lit * EI_SUN_E;
}
// Surface colour seen through the air between it and the eye.
vec3 eiAerial(vec3 col, vec3 viewPos, vec3 sunDir, float sunE) {
  if (uEarthR <= 0.0) return col;
  float t = length(viewPos);
  vec3 d = viewPos / t;
  vec3 trans;
  vec3 add = eiScatter(d, eiShellPath(d, t), sunDir, sunE, trans);
  return col * trans + add;
}
// ---- Regional imagery around the field: Sentinel-2 (2025-09-16) on the ground's tangent plane
// (east, north metres from HOME), two levels: ±10.24 km at 10 m and ±40.96 km at 40 m. Each is
// feathered at its edge and where it has no data; the 10 m level wins where both exist.
uniform sampler2D uS2a;
uniform sampler2D uS2b;
uniform float uRegionalMix;
vec4 eiS2(sampler2D t, vec2 enu, float halfM) {
  vec2 uv = enu / (2.0 * halfM) + 0.5;
  // feathered over the outer third with round corners, so neither level's edge reads as a line
  vec2 dq = abs(uv - 0.5) * 2.0;
  float edge = 1.0 - smoothstep(0.66, 0.99, 0.66 + length(max(dq - 0.66, 0.0)));
  vec4 c = texture2D(t, clamp(uv, 0.0, 1.0));
  return vec4(c.rgb, smoothstep(0.6, 1.0, c.a) * edge);
}
// rgb and coverage (0 … 1) of the regional imagery at a tangent-plane point (metres).
vec4 eiRegional(vec2 enu) {
  if (uRegionalMix <= 0.0) return vec4(0.0);
  vec4 b = eiS2(uS2b, enu, ${S2_LEVELS[1].halfM.toFixed(1)});
  vec4 a = eiS2(uS2a, enu, ${S2_LEVELS[0].halfM.toFixed(1)});
  vec3 c = mix(b.rgb, a.rgb, a.a);
  return vec4(c, max(a.a, b.a) * uRegionalMix);
}
float eiClouds(vec3 d, float fwRad) {
  vec2 ll = eiLatLon(d);
  vec2 uv = vec2((ll.y + EI_PI) / (2.0 * EI_PI), (ll.x + 0.5 * EI_PI) / EI_PI);
  return textureLod(uClouds, uv, eiLod(fwRad, 2.0 * EI_PI / 2048.0)).r;
}
`

let tex: { dayW: Texture; dayE: Texture; inset: Texture; night: Texture; clouds: Texture; s2a: Texture; s2b: Texture } | null = null
let loaded = 0
let loadedAt = -1
let regionalLoaded = 0
let regionalAt = -1

function load(url: string, srgb: boolean, regional = false): Texture {
  const t = new TextureLoader().load(url, () => {
    if (regional) {
      if (++regionalLoaded === 2) regionalAt = performance.now()
    } else if (++loaded === 5) loadedAt = performance.now()
  })
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
  t.generateMipmaps = true
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.anisotropy = 8
  return t
}

export function earthTextures() {
  if (!tex) {
    tex = {
      dayW: load(dayWUrl, true),
      dayE: load(dayEUrl, true),
      inset: load(insetUrl, true),
      night: load(nightUrl, false),
      clouds: load(CLOUDS_URL, false),
      s2a: load(s2aUrl, true, true),
      s2b: load(s2bUrl, true, true),
    }
    tex.clouds.wrapS = RepeatWrapping
  }
  return tex
}

/** 0 → 1 over 0.8 s once every texture has arrived. */
export function imageryMix(): number {
  if (loadedAt < 0) return 0
  const t = Math.min(1, (performance.now() - loadedAt) / 800)
  return t * t * (3 - 2 * t)
}

/** 0 → 1 over 0.8 s once both Sentinel-2 levels have arrived. */
export function regionalMix(): number {
  if (regionalAt < 0) return 0
  const t = Math.min(1, (performance.now() - regionalAt) / 800)
  return t * t * (3 - 2 * t)
}

/** Shared uniform objects (one set for every Earth and ground material). */
let shared: Record<string, { value: unknown }> | null = null
export function earthImageryUniforms() {
  if (!shared) {
    const t = earthTextures()
    shared = {
      uDayW: { value: t.dayW },
      uDayE: { value: t.dayE },
      uInset: { value: t.inset },
      uNight: { value: t.night },
      uClouds: { value: t.clouds },
      uImageryMix: { value: 0 },
      uS2a: { value: t.s2a },
      uS2b: { value: t.s2b },
      uRegionalMix: { value: 0 },
      uEarthC: { value: new Vector3() },
      uEarthR: { value: 0 },
      uAtmoTop: { value: 1 + ATMOSPHERE_TOP_M / R_EARTH_M },
      uTau: { value: new Vector3(...TAU_VERTICAL) },
    }
  }
  return shared
}

/** Atmosphere: the scale height folded into a uniform shell of this thickness (m). */
export const ATMOSPHERE_TOP_M = 60e3
/** Vertical optical depth of the whole shell per channel (Rayleigh-like: blue strongest). */
export const TAU_VERTICAL = [0.05, 0.11, 0.26] as const

/**
 * Call once per frame (any visual drawn every frame near the Earth): the load fade, and the
 * Earth's centre and radius in view space (doubles → float, units of U) for aerial perspective.
 */
export function tickImagery(graph?: ScaleGraph, view?: View) {
  if (!shared) return
  shared.uImageryMix.value = imageryMix()
  shared.uRegionalMix.value = regionalMix()
  if (graph && view) {
    const tr = nodeTransform(graph, view, 'earth')
    ;(shared.uEarthC.value as Vector3).set(tr.t[0], tr.t[1], tr.t[2])
    shared.uEarthR.value = tr.radiusU
  }
}
