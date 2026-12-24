/** Four times of day, and the sky that goes with each. Every shader of the picture reads the same values. */
import * as T from 'three'
import { noiseTexture, rippleTexture } from './noise'

type Colour = readonly [r: number, g: number, b: number]
export type Hour = {
  /** Where the sun or moon stands: turns to the right of straight ahead, then height, in degrees. */
  sun: readonly [turn: number, height: number]
  sunColour: Colour; top: Colour; mid: Colour; low: Colour; glow: Colour
  cloudLit: Colour; cloudDark: Colour; clouds: number
  /** Water looked straight into, and where it is shallow. */
  deep: Colour; shallow: Colour
  soil: Colour; moss: Colour; sand: Colour
  /** The letters on the banks: foot, body, second body, sunlit edge. */
  foot: Colour; reed: Colour; reedToo: Colour; edge: Colour
  /** Part of the view lost for every unit of distance. */
  fog: number
  /** Lamplight, zero by day. */
  lamp: number
  /** Light that falls on the white paper from in front. */
  paper: Colour
  paperSide: Colour
}
export const HOURS = {
  evening: {
    sun: [10, 2.9], sunColour: [1, .52, .19], top: [.040, .105, .27], mid: [.33, .27, .42], low: [.98, .47, .22], glow: [.92, .33, .07],
    cloudLit: [1.35, .60, .30], cloudDark: [.22, .17, .29], clouds: .66,
    deep: [.008, .050, .072], shallow: [.040, .105, .100], soil: [.042, .024, .015], moss: [.026, .034, .013], sand: [.23, .135, .07],
    foot: [.008, .009, .007], reed: [.120, .040, .012], reedToo: [.020, .052, .026], edge: [1.45, .60, .17],
    fog: .0088, lamp: .25, paper: [1.02, .95, .86], paperSide: [.60, .21, .075],
  },
  dusk: {
    sun: [-14, 3], sunColour: [.42, .30, .34], top: [.006, .016, .050], mid: [.022, .050, .120], low: [.24, .185, .24], glow: [.16, .08, .07],
    cloudLit: [.20, .15, .20], cloudDark: [.018, .028, .062], clouds: .5,
    deep: [.003, .012, .026], shallow: [.008, .024, .040], soil: [.006, .009, .014], moss: [.005, .011, .013], sand: [.030, .034, .048],
    foot: [.002, .004, .008], reed: [.010, .020, .030], reedToo: [.014, .018, .034], edge: [.10, .13, .20],
    fog: .010, lamp: 1, paper: [.17, .21, .30], paperSide: [.022, .032, .055],
  },
  day: {
    sun: [-38, 38], sunColour: [1, .95, .86], top: [.075, .235, .56], mid: [.27, .50, .78], low: [.74, .84, .90], glow: [.22, .19, .13],
    cloudLit: [1.0, .98, .95], cloudDark: [.58, .67, .78], clouds: .55,
    deep: [.004, .115, .195], shallow: [.095, .52, .49], soil: [.20, .185, .095], moss: [.085, .17, .050], sand: [.78, .66, .45],
    foot: [.02, .04, .02], reed: [.09, .17, .05], reedToo: [.16, .16, .05], edge: [.7, .75, .42],
    fog: .0042, lamp: 0, paper: [1, .98, .94], paperSide: [.10, .075, .05],
  },
  mist: {
    sun: [4, 17], sunColour: [.60, .72, .82], top: [.018, .050, .078], mid: [.060, .125, .155], low: [.235, .33, .345], glow: [.13, .19, .20],
    cloudLit: [.27, .36, .38], cloudDark: [.045, .085, .105], clouds: .5,
    deep: [.007, .030, .038], shallow: [.022, .062, .066], soil: [.016, .026, .025], moss: [.014, .032, .028], sand: [.085, .110, .105],
    foot: [.006, .013, .014], reed: [.026, .052, .048], reedToo: [.040, .052, .058], edge: [.36, .50, .52],
    fog: .0235, lamp: .6, paper: [.74, .82, .83], paperSide: [.075, .125, .135],
  },
} as const satisfies Record<string, Hour>
export type HourId = keyof typeof HOURS

const NAMES = ['sunColour', 'top', 'mid', 'low', 'glow', 'cloudLit', 'cloudDark', 'deep', 'shallow', 'soil', 'moss', 'sand', 'foot', 'reed', 'reedToo', 'edge', 'paper', 'paperSide'] as const, SINGLE = ['clouds', 'fog', 'lamp'] as const
const u = (name: string) => `u${name[0].toUpperCase()}${name.slice(1)}`

/** The uniforms every part shares; changing the hour changes them all at once. */
export class Light {
  readonly uniforms: Record<string, T.IUniform> = { uSun: { value: new T.Vector3() }, uTime: { value: 0 }, uEye: { value: new T.Vector3() }, uLampAt: { value: new T.Vector3() }, uAbove: { value: 0 }, uNoise: { value: noiseTexture() }, uRipple: { value: rippleTexture() } }
  private now: Record<string, number[]> = {}
  /** Turns the sun further to the right, out of a narrow picture. */
  aside = 0
  constructor(hour: HourId) { for (const n of NAMES) this.uniforms[u(n)] = { value: new T.Vector3() }; for (const n of SINGLE) this.uniforms[u(n)] = { value: 0 }; this.go(hour, 1) }
  /** Moves the light a part of the way (`k`, 0 to 1) to an hour. */
  go(hour: HourId, k: number) {
    const to = HOURS[hour] as Hour, step = (name: string, goal: readonly number[]) => { const was = this.now[name] ??= [...goal]; goal.forEach((g, i) => { was[i] += (g - was[i]) * k }); return was }
    const [turn, height] = step('sun', to.sun).map((v, i) => (i ? v : v + this.aside) * Math.PI / 180); this.uniforms.uSun.value.set(Math.sin(turn) * Math.cos(height), Math.sin(height), -Math.cos(turn) * Math.cos(height))
    for (const n of NAMES) { const [r, g, b] = step(n, to[n]); this.uniforms[u(n)].value.set(r, g, b) }
    for (const n of SINGLE) this.uniforms[u(n)].value = step(n, [to[n]])[0]
  }
  dispose() { this.uniforms.uNoise.value.dispose(); this.uniforms.uRipple.value.dispose() }
}

export const skyGlsl = /* glsl */`
uniform vec3 uSun, uSunColour, uTop, uMid, uLow, uGlow, uCloudLit, uCloudDark, uEye; uniform float uTime, uClouds, uFog, uAbove; uniform sampler2D uNoise;
float power(float x, float n) { return pow(clamp(x, 1e-4, 1.), n); }
vec3 air(vec3 d) {
  float h = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 c = mix(uLow, uMid, smoothstep(0., .22, h)); c = mix(c, uTop, smoothstep(.10, .62, h));
  return c + uGlow * (power(s, 5.) * .22 + power(s, 40.) * .55);
}
vec3 sky(vec3 d) {
  vec3 c = air(d); float s = max(dot(d, uSun), 0.), h = max(d.y, 0.);
  vec2 at = d.xz / (h + .11) * .036 + vec2(uTime * .00045, 0.);
  float a = texture(uNoise, at * vec2(1., 1.7)).r, b = texture(uNoise, at * vec2(3.1, 5.2) + a * .13).g, cover = a * .72 + b * .36;
  float thick = smoothstep(1. - uClouds, 1.12 - uClouds * .55, cover) * smoothstep(.012, .10, h);
  vec3 lit = mix(uCloudDark, uCloudLit, clamp(power(s, 3.) * 1.15 + (1. - thick) * .45 - h * .5, 0., 1.));
  c = mix(c, lit, thick * .82);
  return c + uSunColour * (smoothstep(.99972, .99988, s) * 16. + power(s, 1400.) * 1.6) * (1. - thick * .7);
}
/** Distance turns everything into air. */
vec3 far(vec3 c, vec3 at) { vec3 v = at - uEye; float l = length(v); vec3 d = v / l; return mix(air(vec3(d.x, max(d.y, 0.), d.z)) * (1. - .08 * smoothstep(.0, .12, -d.y)), c, exp(-max(l - 9., 0.) * uFog)); }
`
