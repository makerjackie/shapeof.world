import type { Point, Rules } from './model'
import type { Shape } from './collection'
import type { View } from './story'

// The lens shift and the light direction agree with scripts/strange-attractors/observatory.cpp.
// All screen coordinates here are CSS pixels from the top left. +Y goes into the room.
export type Lens = {
  width: number; height: number; tall: boolean
  image: [number, number, number, number]
  camera: [number, number, number, number]
  scale: number
}

export function lens(width: number, height: number): Lens {
  const tall = width / height <= .92
  const w = Math.max(width, height * (tall ? .5 : 1.6))
  const h = w / (tall ? .5 : 1.6)
  const x = tall ? .535 : .651, y = tall ? .54 : .42
  const focal = w * (tall ? 1.31 : .758)
  const span = tall ? Math.min(.842 * width, .64 * height) : Math.min(.55 * width, .894 * height)
  return {
    width, height, tall,
    image: [x * (w - width) / w, y * (h - height) / h, width / w, height / h],
    camera: [x * width, y * height, focal, tall ? 2.01 : 1.71],
    scale: span * 6.2 / (56 * focal),
  }
}

export type Pose = {
  angle: number
  roll: number
  pitch: number
  radius: number
  lift: number
  scale: number
  aspect: number
  z0: number
}

export function compose(l: Lens, { rho, sigma, beta }: Rules, dial: boolean, t: number, close = Number(dial)): Pose {
  const { width: w, height: h, tall, camera: [, cy, f, eye] } = l
  const high = rho > 50
  // Wide excursions near the end of the dial need headroom. Keep the same
  // magnification either side of the intermittent transition.
  const margin = Math.sqrt(Math.max(1, beta * 3 / 8) * Math.max(1, sigma / 10))
  const size = high ? (rho >= 167 ? .25 : .285) / margin : rho === 12 ? 1.68 : 1
  const centre = tall
    ? .518 - close * Math.max(.032, .068 - .01 * h / w)
    : h < 510 ? .452 : .427
  return {
    angle: .587 + .06 * close + (.171 - .078 * close) * Math.sin(.231 * t),
    roll: .117 + .034 * Math.sin(.26 * t),
    pitch: .036 + .057 * close - (.202 - .108 * close) * Math.cos(.192 * t),
    radius: tall ? .395 * w : Math.min(.228 * w, .39 * h),
    lift: eye + (cy - h * centre) * 6.2 / f,
    scale: l.scale * size,
    aspect: (tall ? 1.047 : .807) * (high ? .96 : 1),
    z0: high ? rho : rho < 1 ? 0 : rho === 12 ? 11 : 25,
  }
}

// The eye and room never move. A plane at constant z rotates into the
// light with the cloud. Each specimen has its own view and rate of precession.
export function arrange(l: Lens, rules: Rules, view: View, shape: Shape, t: number, layout: number): Pose {
  const p = compose(l, rules, view === 'dial', t, layout)
  const { width: w, height: h, tall, camera: [, cy, f, eye] } = l
  const center = (v: number) => { p.lift = eye + (cy - h * v) * 6.2 / f }
  if (view === 'opening' || view === 'one') {
    if (tall && h / w < 2.06) {
      center(Math.min(.609, .54 + Math.max(0, 1.99 - h / w) * .185))
      p.scale *= Math.min(1, h / w * .522)
    } else if (!tall && h < 455 && w < 755) {
      p.scale *= .93
    }
  }
  if (view === 'slice') {
    p.angle = .883; p.roll = 0; p.pitch = .508
    p.aspect = .93
    p.scale *= tall ? .805 : .843
    center(tall ? .546 : h < 510 ? .475 : .453)
  }
  if (view === 'own' || view === 'night' || view === 'drawers') {
    const small = tall && h / w < 1.95
    if (tall) {
      center(view === 'drawers' ? (small ? .447 : .451) : small ? .491 : .47)
      if (view === 'drawers') p.scale *= small ? .78 : .94
      else if (small) p.scale *= .868
    }
    const base = p.scale * (!tall && h < 510 ? .935 : 1)
    const animate = (rate: number, angle: number, pitch: number, roll: number, excursion = .105) => {
      p.angle = angle + excursion * Math.sin(t * rate)
      p.pitch = pitch + excursion * .6 * Math.sin(t * rate * .84)
      p.roll = roll + .044 * Math.sin(t * rate * .65)
      p.z0 = 0
    }
    if (shape === 'lorenz') {
      p.scale *= Math.min(1.06, 1 / Math.pow(rules.rho / 28, .77)) / Math.max(1, Math.sqrt(rules.sigma / 10))
      p.z0 = rules.rho * .9
    } else if (shape === 'rossler') {
      animate(.148, -.147, .931, -.025, .152)
      p.z0 = 5.86 * rules.rho / 5.7
      p.scale = base * 1.85 * Math.pow(5.7 / rules.rho, .78)
      p.aspect = .73 * Math.min(1, Math.pow(.2 / rules.sigma, 2.6))
    } else if (shape === 'chua') {
      animate(.174, .402, .363, .31, .115)
      p.scale = base * 9.28
      p.aspect = .66
    } else if (shape === 'thomas') {
      animate(.112, 2.356, .616, .053, .051)
      p.scale = base * 4.68
      p.aspect = 1
    } else {
      animate(.129, -.64, 1.677, .021, .103)
      p.scale = base * 7.99 / Math.max(1, Math.sqrt(rules.sigma / .2))
      p.aspect = 1
    }
  }
  return p
}

export function interpolate(a: Pose, b: Pose, t: number): Pose {
  if (t >= 1) return b
  const result = { ...a }
  for (const k of Object.keys(a) as (keyof Pose)[]) result[k] += (b[k] - a[k]) * t
  return result
}

/** Columns of the linear part of state → room. Rotate, then tilt the wings slightly. */
export function axes(pose: Pose) {
  const { scale: s, aspect, roll, angle, pitch } = pose
  const a = Math.cos(angle), b = Math.sin(angle), c = Math.cos(roll), d = Math.sin(roll)
  const e = Math.cos(pitch), f = Math.sin(pitch)
  function tilt(x: number, y: number, z: number) {
    return [s * x, s * (y * e - z * f), s * (y * f + z * e)]
  }
  return [
    ...tilt(a * c, -b, a * d),
    ...tilt(b * c, a, b * d),
    ...tilt(-d * aspect, 0, c * aspect),
  ]
}

export function project(l: Lens, pose: Pose, [x, y, z]: Point): Point {
  const [cx, cy, f, eye] = l.camera
  const a = axes(pose), dz = z - pose.z0
  const depth = x * a[1] + y * a[4] + dz * a[7]
  const k = f / (6.2 + depth)
  return [cx + (x * a[0] + y * a[3] + dz * a[6]) * k, cy - (x * a[2] + y * a[5] + dz * a[8] + pose.lift - eye) * k, depth]
}

/** Keep depth during a pinch. A lift off the exact z axis avoids the exceptional
 * straight-down solution when the pointer starts in the middle of the picture. */
export function pick(l: Lens, pose: Pose, u: number, v: number, depth: number): Point {
  const [cx, cy, focal, eye] = l.camera, s = pose.scale
  const k = (6.2 + depth) / (focal * s)
  const x = (u - cx) * k, vertical = (cy - v) * k + (eye - pose.lift) / s
  const e = Math.cos(pose.pitch), f = Math.sin(pose.pitch)
  const z = vertical * e - f * depth / s
  const a = Math.cos(pose.angle), b = Math.sin(pose.angle)
  const c = Math.cos(pose.roll), d = Math.sin(pose.roll)
  const r = Math.min(30, Math.max(-30, c * x + d * z))
  const along = e * depth / s + f * vertical
  const y = r * r + along * along < .0036 ? .06 : along
  return [a * r - b * y, b * r + a * y, Math.min(50, Math.max(2, pose.z0 + (-d * x + c * z) / pose.aspect))]
}

export const lensGLSL = String.raw`
uniform vec2 size;
uniform vec4 camera;
uniform mat3 axes;
uniform vec2 origin;
const vec2 sunlight = vec2(.715,.47);
vec3 room(vec3 state) {
  return axes * (state - vec3(0.,0.,origin.x)) + vec3(0.,0.,origin.y);
}
vec2 screen(vec3 p) {
  return camera.xy + vec2(p.x, camera.w - p.z) * camera.z / max(.2, 6.2 + p.y);
}
vec4 clip(vec2 css) {
  return vec4((css / size - .5) * vec2(2., -2.), 0., 1.);
}
vec2 floorUV(vec2 p) {
  return (p + vec2(1.,1.)) / vec2(9.,7.) + .5;
}
vec2 onFloor(vec3 p) {
  return p.xy - sunlight*p.z;
}
vec2 slit(vec2 ground) {
  vec2 q = ground + vec2(1.04,.07);
  return mat2(.924,-.383,.383,.924) * q;
}
float incident(vec2 slot) {
  vec2 d = vec2(2.51,1.51) - abs(slot);
  vec2 frame = abs(slot - vec2(1.94,-.83));
  frame.y = min(frame.y, abs(slot.y-.64));
  float clear = smoothstep(.0,.14,min(frame.x,frame.y));
  return (.5+.5*clear) * smoothstep(-.32,.25,min(d.x,d.y));
}
`
