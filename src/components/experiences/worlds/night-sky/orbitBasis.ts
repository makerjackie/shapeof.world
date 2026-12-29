// Fit and evaluation use the same reference plane, dynamical time and terms.
// Longitudes are in the ecliptic of J2000 (AE Rotation_EQJ_ECL).
const cosE = 0.9174821430670688,
  sinE = 0.3977769691083922
export const ecliptic = (x: number, y: number, z: number) => [x, cosE * y + sinE * z, -sinE * y + cosE * z]
export const equatorial = (x: number, y: number, z: number) => [x, cosE * y - sinE * z, sinE * y + cosE * z]

/** First four powers of time modulating orbital harmonics. In particular
 * the residual vanishes at J2000. This is a correction to, not a substitute
 * for, the built-in lunar and planetary theories. */
export function harmonics(body: string, tt: number, longitude: number) {
  const tau = 2 * Math.PI,
    t = tt / 36525,
    u = t / 50
  const angles = [longitude, 2 * longitude]
  if (body === 'Mars' || body === 'Mercury') {
    angles.push(3 * longitude, 4 * longitude, 5 * longitude, 6 * longitude)
  } else if (body === 'Moon') {
    // Mean elongation, anomaly and argument of latitude (AE CalcMoon).
    const d = tau * (0.82736186 + 1236.85308708 * t - 0.00000397 * t * t)
    const m = tau * (0.37489701 + 1325.55240982 * t + 0.00002565 * t * t)
    const f = tau * (0.25909118 + 1342.2278298 * t - 0.00000892 * t * t)
    angles.push(m, 2 * d - m, f, 2 * d, 2 * m, 2 * f, m + f, m - f, 2 * d - f, 2 * d - m - f, 2 * d - m + f)
  } else if (body === 'Jupiter' || body === 'Saturn') {
    // Include synodic harmonics and the long beat of the 5:2 near-resonance.
    const j = tau * (0.095 + 0.000230799 * tt),
      s = tau * (0.14 + 0.000092943 * tt),
      g = 2 * j - 5 * s
    angles.push(
      g,
      2 * g,
      3 * g,
      2 * (j - s),
      j - s,
      3 * (j - s),
      g + longitude,
      g - longitude,
      g + 2 * longitude,
      g - 2 * longitude,
    )
  }
  const terms: number[] = []
  const push = (k: number) => terms.push(k * u, k * u * u, k * u * u * u, k * u * u * u * u)
  push(1)
  for (const angle of angles) {
    push(Math.sin(angle))
    push(Math.cos(angle))
  }
  return terms
}
