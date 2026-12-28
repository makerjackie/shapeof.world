/** 一步一步的安排：每一步叫什么，走多少年算做完。 */
import { MAX_UPLIFT_M_PER_YR } from './landscape-model'
import { SAMPLE_YEARS } from './simulation'

export const STEPS = ['open', 'push', 'limit', 'rain', 'rest', 'free'] as const
export type StepId = (typeof STEPS)[number]

/** 时间比例：按住 1 秒 = 20 万年。 */
export const HOLD_SPEED = 200_000
/** 直接跳到后面的步骤时，把前面没推的山快进出来。 */
export const CATCH_UP_SPEED = 1_100_000
/** 没人推的时候山变得慢，时间走快一点。 */
export const REST_SPEED = 600_000
/** 按到这么久，河网已经看得清。 */
export const VALLEYS_YEARS = 700_000
/** 按到这么久，山顶早就不长了。 */
export const GROWN_YEARS = 1_500_000
/** 改了雨量以后，过这么久山高就稳定下来。 */
export const RAIN_SETTLE_YEARS = 900_000
/** “松手以后”看多久。 */
export const REST_YEARS = 3_200_000

const LATELY_YEARS = 500_000

/** 最近 50 万年山顶长高了多少米。 */
export function growthLately(history: ReadonlyArray<number>): number {
  const back = LATELY_YEARS / SAMPLE_YEARS
  if (history.length < 2) return 0
  return history[history.length - 1] - history[Math.max(0, history.length - 1 - back)]
}

/** 山顶长到头了：最近 30 万年里，推上去的大半都被削掉了。 */
export function hasStalled(history: ReadonlyArray<number>): boolean {
  const back = 300_000 / SAMPLE_YEARS
  if (history.length <= back * 2) return false
  const grown = history[history.length - 1] - history[history.length - 1 - back]
  return grown < 300_000 * MAX_UPLIFT_M_PER_YR * 0.15
}
