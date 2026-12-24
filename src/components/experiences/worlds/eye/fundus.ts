/**
 * The back of the eye. Positions are millimetres along the retina from the middle of the yellow spot: +x towards the nose, y up (a right eye).
 * The vessels are grown here from the anatomy: four pairs leave the disc, arch around the yellow spot and never cross its middle.
 */
import { CanvasTexture, type Texture } from 'three'
import { dice, clamp } from './math'

/** Middle of the optic disc: 15.5 degrees from the middle of sight and 1.5 degrees above it, at 0.29 mm a degree. */
export const disc = { x: 4.5, y: 0.44, wide: 0.88, high: 0.96 }
/** Half the width of the map, in mm along the retina. */
export const span = 18

export function drawVessels(size: number): Texture {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!, d = dice(41), px = size / span / 2
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round'
  const X = (x: number) => (x + span) * px, Y = (y: number) => (span - y) * px
  type Dot = [number, number, number]
  const stroke = (dots: Dot[], colour: string, thin = 1) => { g.strokeStyle = colour; for (let i = 1; i < dots.length; i++) { const a = dots[i - 1]!, b = dots[i]!; g.lineWidth = Math.max(0.7, (a[2] + b[2]) / 2 * px * thin); g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.lineTo(X(b[0]), Y(b[1])); g.stroke() } }
  const draw = (dots: Dot[], artery: boolean) => { stroke(dots, artery ? '#ff0000' : '#00ff00'); if (dots[0]![2] > 0.05) stroke(dots, '#0000ff', 0.24) }
  const branch = (x: number, y: number, a: number, wide: number, left: number, artery: boolean, depth: number) => {
    const dots: Dot[] = [[x, y, wide]]; let bend = 0
    while (left > 0 && wide > 0.008) {
      const step = 0.16, r = Math.hypot(x, y); if (r < 0.55 || Math.hypot(x, y) > span * 0.97) break
      // Inside the arches vessels point at the yellow spot; outside they run away from the disc.
      const inner = clamp((4.6 - r) / 2.4), to = inner > 0.3 ? Math.atan2(-y, -x) : Math.atan2(y - disc.y, x - disc.x); let off = to - a; off = Math.atan2(Math.sin(off), Math.cos(off))
      bend = bend * 0.9 + d.bell() * 0.05; a += off * (inner > 0.3 ? 0.045 : 0.018) + bend * 0.6; x += Math.cos(a) * step; y += Math.sin(a) * step; wide *= 0.985; left -= step; dots.push([x, y, wide])
      if (depth < 4 && d() < 0.052) { const s = d() < 0.5 ? -1 : 1, w = wide * d.from(0.5, 0.8); branch(x, y, a + s * d.from(0.5, 1.05), w, left * d.from(0.35, 0.8) + 0.6, artery, depth + 1); wide *= 0.94 }
    }
    draw(dots, artery)
  }
  const trunk = (way: [number, number][], wide: number, artery: boolean, shift: number) => {
    const dots: Dot[] = [], at = (k: number, i: number) => way[clamp(k, 0, way.length - 1)]![i]!; let wx = 0, wy = 0
    for (let k = 0; k < way.length - 1; k++) for (let j = 0; j < 22; j++) {
      const t = j / 22, f = (i: number) => { const a = at(k - 1, i), b = at(k, i), e = at(k + 1, i), h = at(k + 2, i); return 0.5 * (2 * b + (e - a) * t + (2 * a - 5 * b + 4 * e - h) * t * t + (3 * b - a - 3 * e + h) * t * t * t) }
      wx = wx * 0.9 + d.bell() * 0.03; wy = wy * 0.9 + d.bell() * 0.03; const go = (k + t) / (way.length - 1), sway = Math.sin(go * 17 + shift * 9) * 0.13 * Math.min(1, go * 6)
      dots.push([f(0) + wx + shift * 0.32 * Math.min(1, go * 8), f(1) + wy + sway + shift * 0.42 * Math.sign(f(1) - disc.y) * Math.min(1, go * 5), wide * (1 - 0.72 * go)])
    }
    draw(dots, artery)
    for (let i = 8; i < dots.length - 2; i += 6 + Math.floor(d() * 8)) { const p = dots[i]!, q = dots[i + 1]!, a = Math.atan2(q[1] - p[1], q[0] - p[0]), s = d() < 0.5 ? -1 : 1; branch(p[0], p[1], a + s * d.from(0.6, 1.2), p[2] * d.from(0.35, 0.62), d.from(2.5, 7), artery, 1) }
  }
  for (const s of [1, -1]) for (const artery of [false, true]) {
    const o = artery ? 0.5 : -0.4, w = artery ? 0.125 : 0.165
    trunk([[disc.x, disc.y], [4.35, disc.y + s * 1.5], [3.2, s * 3.2], [0.8, s * 4.3], [-2.8, s * 4.2], [-6, s * 4.9], [-9.5, s * 6.8], [-13, s * 8.6]], w, artery, o)
    trunk([[disc.x, disc.y], [5.3, disc.y + s * 1.2], [7.2, s * 3.4], [9.8, s * 5.2], [12.4, s * 8], [13.4, s * 10.6]], w * 0.85, artery, o)
    trunk([[disc.x, disc.y], [4.7, disc.y + s * 1.6], [4.9, s * 4.8], [3.6, s * 8.6], [2.6, s * 12.6], [2.2, s * 16]], w * 0.7, artery, o)
  }
  for (const [y, a] of [[0.5, 2.9], [-0.3, 3.3]] as const) branch(disc.x - 0.5, disc.y + y, a, 0.04, 3.2, true, 2)
  const t = new CanvasTexture(c); t.anisotropy = 8; return t
}

/** Colour of the back of the eye at `m`. */
export const fundusGlsl = /* glsl */ `
  uniform sampler2D uVessels;
  vec3 fundus(vec2 m) {
    float r = length(m); vec2 o = (m - vec2(${disc.x}, ${disc.y})) / vec2(${disc.wide}, ${disc.high}); float q = length(o), a = atan(o.y, o.x);
    vec3 c = mix(vec3(.70, .200, .058), vec3(.40, .085, .030), smoothstep(1., 17., r));
    // The vessel layer behind the retina shimmers through as a coarse net.
    vec2 w = m + vec2(cloud(vec3(m * .8, 1.)), cloud(vec3(m * .8, 5.))) * 1.1; float net = 1. - abs(cloud(vec3(w * 1.25, 3.)) * 2. - 1.), net2 = 1. - abs(cloud(vec3(w * 2.6, 8.)) * 2. - 1.);
    c *= .74 + .34 * smoothstep(.55, 1., net) * smoothstep(1.5, 7., r) + .16 * smoothstep(.6, 1., net2) + .16 * clouds(vec3(m * 7., 4.));
    c = mix(c, vec3(.34, .070, .020), .74 * exp(-r * r / 3.4)); c = mix(c, vec3(.22, .038, .012), .6 * exp(-r * r / .32)); c += vec3(.30, .17, .06) * exp(-r * r / .012);
    // Nerve fibres stream towards the disc.
    float fibre = cloud(vec3(a * 34., q * .5, 2.)) * cloud(vec3(a * 11., q * .3, 6.)); c += vec3(.30, .15, .08) * fibre * smoothstep(7.5, 1.2, q) * .55 * (1. - exp(-r * r / 6.));
    float edge = smoothstep(1.10, .93, q + (cloud(vec3(o * 2., 4.)) - .5) * .10); c = mix(c, c * .55, smoothstep(1.35, 1.05, q) * .5);
    vec3 plate = mix(vec3(.86, .40, .17), vec3(1., .80, .52), smoothstep(.62, .22, length(o + vec2(.10, 0.)))); plate *= .86 + .2 * cloud(vec3(a * 9., q * 4., 1.)); c = mix(c, plate, edge);
    vec3 v = texture2D(uVessels, m / ${(span * 2).toFixed(1)} + .5).rgb; vec3 soft = textureLod(uVessels, (m + vec2(.05, -.06)) / ${(span * 2).toFixed(1)} + .5, 2.5).rgb;
    c *= 1. - .30 * clamp(soft.r + soft.g, 0., 1.);
    c = mix(c, vec3(.215, .010, .012), clamp(v.g, 0., 1.) * .90); c = mix(c, vec3(.46, .040, .020), clamp(v.r, 0., 1.) * .88); c += vec3(.34, .13, .08) * v.b * .5;
    return c;
  }
`
