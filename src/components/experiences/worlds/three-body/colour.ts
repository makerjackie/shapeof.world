/** Colour of a glowing body as the eye sees it, worked out from Planck's law and the standard eye. */

const bell = (x: number, middle: number, left: number, right: number) => { const t = (x - middle) / (x < middle ? left : right); return Math.exp(-0.5 * t * t) }
/** How strongly the three kinds of cone see a wavelength in nanometres (Wyman, Sloan and Shirley 2013). */
const eye = (l: number) => [1.056 * bell(l, 599.8, 37.9, 31) + 0.362 * bell(l, 442, 16, 26.7) - 0.065 * bell(l, 501.1, 20.4, 26.2), 0.821 * bell(l, 568.8, 46.9, 40.5) + 0.286 * bell(l, 530.9, 16.3, 31.1), 1.217 * bell(l, 437, 11.8, 36) + 0.681 * bell(l, 459, 26, 13.8)]

function seen(heat: number) {
  const sum = [0, 0, 0]
  for (let l = 380; l <= 780; l += 5) { const planck = 1 / (l ** 5 * (Math.exp(1.438777e7 / (l * heat)) - 1)), e = eye(l); for (let k = 0; k < 3; k++) sum[k] += planck * e[k] }
  const [x, y, z] = sum.map(v => v / heat ** 4)
  return [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z]
}
const daylight = seen(5772)
/** Red, green and blue of one watt from a star, when one watt of our Sun counts as 1, 1, 1. A cool star gives much of its heat as infrared, so it looks dimmer. */
export const starColour = (heat: number) => seen(heat).map((v, k) => v / daylight[k]) as [number, number, number]
