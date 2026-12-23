import { Vector3 } from 'three'

/** Globe radius in scene units; everything else is measured against it. */
export const R = 10
const KM = R / 6371
const rad = Math.PI / 180
/** Heights are drawn this many times too tall, less so close to the ground. */
export const FAR_TALL = 26, NEAR_TALL = 11
export const tallAt = (distance: number) => NEAR_TALL + (FAR_TALL - NEAR_TALL) * Math.min(1, Math.max(0, (distance - 4) / 8))
export const kmToUnits = (km: number, tall: number) => km * KM * tall

export function onGlobe(lon: number, lat: number, radius = R, out = new Vector3()) {
  const c = Math.cos(lat * rad)
  return out.set(radius * c * Math.sin(lon * rad), radius * Math.sin(lat * rad), radius * c * Math.cos(lon * rad))
}

export const glslGlobe = /* glsl */`
  const float R = ${R.toFixed(1)};
  const float KM = ${KM.toFixed(8)};
  vec3 onGlobe(vec2 lonLat) {
    vec2 a = radians(lonLat);
    return vec3(cos(a.y) * sin(a.x), sin(a.y), cos(a.y) * cos(a.x));
  }
`
/** Where the climate grid lies, and a smooth (bicubic) read of it. */
export const glslGrid = /* glsl */`
  const vec4 GRID = vec4(30.0, -10.0, 130.0, 70.0);
  const vec2 CELLS = vec2(105.0, 71.0);
  vec2 gridUv(vec2 lonLat) { return ((lonLat - GRID.xy) / GRID.zw * (CELLS - 1.0) + 0.5) / CELLS; }
  float gridInside(vec2 lonLat) {
    vec2 a = smoothstep(vec2(0.0), vec2(9.0, 7.0), lonLat - GRID.xy), b = smoothstep(vec2(0.0), vec2(9.0, 7.0), GRID.xy + GRID.zw - lonLat);
    return a.x * a.y * b.x * b.y;
  }
  vec4 smoothGrid(sampler2D map, vec2 lonLat) {
    vec2 p = gridUv(lonLat) * CELLS - 0.5, f = fract(p); p -= f;
    vec2 f2 = f * f, f3 = f2 * f;
    vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
    vec2 g0 = w0 + w1, g1 = w2 + w3;
    vec2 a = (p + w1 / g0 - 0.5) / CELLS, b = (p + w3 / g1 + 1.5) / CELLS;
    return (texture2D(map, a) * g0.x + texture2D(map, vec2(b.x, a.y)) * g1.x) * g0.y
      + (texture2D(map, vec2(a.x, b.y)) * g0.x + texture2D(map, b) * g1.x) * g1.y;
  }
`
