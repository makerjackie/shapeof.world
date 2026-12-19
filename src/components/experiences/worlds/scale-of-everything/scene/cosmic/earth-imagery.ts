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
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three'
import dayWUrl from '../../assets/cosmic/earth-day-w.webp?url'
import dayEUrl from '../../assets/cosmic/earth-day-e.webp?url'
import insetUrl from '../../assets/cosmic/earth-inset.webp?url'
import nightUrl from '../../assets/cosmic/earth-night.webp?url'

/** NASA Blue Marble clouds, 2048 × 1024 (public/assets/earth-spin-orbit/SOURCES.md). */
const CLOUDS_URL = '/assets/earth-spin-orbit/clouds-nasa-2k.jpg'

export const EARTH_INSET_BOX = { lat0: 20, lat1: 40, lon0: 110, lon1: 130 }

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
  // The East China inset (same mosaic at 500 m), feathered over half a degree.
  float lat = degrees(ll.x);
  float lon = degrees(ll.y);
  vec2 iu = vec2((lon - ${EARTH_INSET_BOX.lon0.toFixed(1)}) / ${(EARTH_INSET_BOX.lon1 - EARTH_INSET_BOX.lon0).toFixed(1)}, (lat - ${EARTH_INSET_BOX.lat0.toFixed(1)}) / ${(EARTH_INSET_BOX.lat1 - EARTH_INSET_BOX.lat0).toFixed(1)});
  vec2 e = min(iu, 1.0 - iu) * 20.0 / 0.5;
  float w = clamp(min(e.x, e.y), 0.0, 1.0);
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
float eiClouds(vec3 d, float fwRad) {
  vec2 ll = eiLatLon(d);
  vec2 uv = vec2((ll.y + EI_PI) / (2.0 * EI_PI), (ll.x + 0.5 * EI_PI) / EI_PI);
  return textureLod(uClouds, uv, eiLod(fwRad, 2.0 * EI_PI / 2048.0)).r;
}
`

let tex: { dayW: Texture; dayE: Texture; inset: Texture; night: Texture; clouds: Texture } | null = null
let loaded = 0
let loadedAt = -1

function load(url: string, srgb: boolean): Texture {
  const t = new TextureLoader().load(url, () => {
    loaded++
    if (loaded === 5) loadedAt = performance.now()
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
    }
  }
  return shared
}

/** Call once per frame from any visual that uses the imagery. */
export function tickImagery() {
  if (shared) shared.uImageryMix.value = imageryMix()
}
