import { Color, Vector3 } from 'three'
/** One tinted glass for every side: 6 for the cube, 8 for the hypercube. How much red, green and blue light each lets through. */
export const GLASS: readonly (readonly [number, number, number])[] = [
  [1.0, 0.27, 0.16], [1.0, 0.63, 0.12], [0.08, 0.60, 0.56], [0.14, 0.34, 0.92], [0.95, 0.30, 0.50], [0.52, 0.76, 0.24], [0.16, 0.66, 0.96], [0.50, 0.30, 0.90],
]
export const glassVectors = () => GLASS.map(c => new Vector3(...c))
/** Where a slice sits along the extra direction, as a colour: the same paint runs through the ball on paper and the ball in the room. */
const PAINT = [[0.10, 0.30, 0.85], [0.06, 0.60, 0.60], [0.95, 0.80, 0.42], [1.0, 0.50, 0.12], [0.98, 0.20, 0.16]] as const
export const paintGlsl = /* glsl */`vec3 paint(float k) { k = clamp(k * .5 + .5, 0., 1.) * 4.; vec3 c = vec3(${PAINT[0].join()});
${PAINT.slice(1).map((c, i) => `c = mix(c, vec3(${c.map(x => x.toFixed(2)).join()}), smoothstep(.12, .88, k - ${i}.));`).join(' ')} return c; }`
export function paintAt(k: number, out = new Color()) {
  const x = Math.min(1, Math.max(0, k * 0.5 + 0.5)) * 4, c = [...PAINT[0]] as number[]
  for (let i = 1; i < 5; i++) { const t = Math.min(1, Math.max(0, (x - (i - 1) - 0.12) / 0.76)), s = t * t * (3 - 2 * t); for (let j = 0; j < 3; j++) c[j] += (PAINT[i][j] - c[j]) * s }
  return out.setRGB(c[0], c[1], c[2])
}
