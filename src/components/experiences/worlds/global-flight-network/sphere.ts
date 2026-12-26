/** Angles are degrees in the catalogue. The 3D basis points east, north and
 * towards the intersection of the equator and Greenwich. See SOURCE.md. */
export type Site = { lat: number; lon: number }
export type Vector = readonly [number, number, number]
export const DEG = Math.PI / 180
export const EARTH_KM = 6371
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const wrap = (lon: number) => lon - Math.floor((lon + 180) / 360) * 360

export function unit({ lat, lon }: Site): Vector {
  const c = Math.cos(lat * DEG)
  return [c * Math.sin(lon * DEG), Math.sin(lat * DEG), c * Math.cos(lon * DEG)]
}

export function geographic([x, y, z]: Vector): Site {
  return { lat: Math.atan2(y, Math.hypot(x, z)) / DEG, lon: Math.atan2(x, z) / DEG }
}

export const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export function angle(a: Vector, b: Vector) {
  return Math.acos(clamp(dot(a, b), -1, 1))
}

/** The tangent at the origin makes interpolation stable near both poles
 * and the date line. Exactly antipodal points admit infinitely many arcs. */
export function greatCircle(a: Vector, b: Vector) {
  const cosine = clamp(dot(a, b), -1, 1)
  const radians = Math.acos(cosine)
  const tangent = (v: Vector, c: number): Vector => {
    const x = v[0] - a[0] * c, y = v[1] - a[1] * c, z = v[2] - a[2] * c
    const length = Math.hypot(x, y, z) || 1
    return [x / length, y / length, z / length]
  }
  const axis: Vector = Math.abs(a[1]) < .99 ? [0, 1, 0] : [1, 0, 0]
  const n = Math.abs(cosine) > 1 - 1e-14 ? tangent(axis, dot(a, axis)) : tangent(b, cosine)
  return {
    radians,
    at(t: number): Vector {
      if (t <= 0) return a
      if (t >= 1) return b
      const c = Math.cos(t * radians), s = Math.sin(t * radians)
      return [c * a[0] + s * n[0], c * a[1] + s * n[1], c * a[2] + s * n[2]]
    },
  }
}

/** A ruler on an equirectangular map interpolates longitude and latitude
 * linearly. Integrate that trace on the sphere, never in screen pixels. */
export function mapRuler(start: Site, end: Site) {
  const dx = wrap(end.lon - start.lon), dy = end.lat - start.lat
  const at = (t: number) => ({ lon: wrap(start.lon + dx * t), lat: start.lat + dy * t })
  let length = 0
  for (let j = 0; j < 512; j++) {
    const lat = start.lat + dy * (j + .5) / 512
    length += Math.hypot(dy, dx * Math.cos(DEG * lat))
  }
  return { at, km: EARTH_KM * DEG * length / 512 }
}
