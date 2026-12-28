/** The imposed boundary wind used in both fire models. The local velocity
 * also depends on buoyancy, log geometry, pressure and entrainment. */
export const GUST_SECONDS = 8
export const WIND_X = -1.4
export const WIND_Z = .5

export function gustEnvelope(timeLeft: number) {
  return timeLeft > 0 && timeLeft < GUST_SECONDS ? Math.sin(Math.PI * timeLeft / GUST_SECONDS) : 0
}

export function windSetting(timeLeft: number) {
  return Math.hypot(WIND_X, WIND_Z) * gustEnvelope(timeLeft)
}
