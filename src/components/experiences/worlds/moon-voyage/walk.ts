/** Guide marks are film times, so a shared cut, a scrub and continuous
 * playback all select the same stop, even across a change of camera. */
import { rideSeconds, startOf, type ChapterId } from './mission'
import { rideWords } from './words'

export type Section = 'launch' | 'moon' | 'pilot' | 'return' | 'parts'

/** 'from' is the edit point. 'seek' lands on the action when skipping
 * ahead. Keep the intervening footage and subtitles on the full reel. */
function mark(chapter: Section, scene: ChapterId, line: number, title: string, seek: number, still = seek) {
  // The historical recording resumes after a short cut at 16.01 seconds.
  const from = scene === 'land' && line === 2 ? 16.01 : rideWords[scene].lines[line].from
  const start = startOf(scene)
  return { chapter, id: scene + '-' + line, title, ride: start + from / rideSeconds, seek: start + seek / rideSeconds, still: start + still / rideSeconds }
}

const marks = [
  mark('launch', 'pad', 0, '点火，飞离地面', 0, 7.2),
  mark('launch', 'stage', 0, '火箭一截截脱落', 2.97),
  mark('launch', 'orbit', 0, '绕地球一圈半', 5.61),
  mark('moon', 'tli', 0, '再推一把，去月球', 1.81),
  mark('moon', 'tli', 1, '掉头，接上登月舱', 13.92),
  mark('moon', 'coast', 0, '滑行近三天', 0),
  mark('moon', 'moon', 0, '到月球，先刹车', 9.1),
  mark('moon', 'moon', 3, '两个人去登月', 24.4),
  mark('moon', 'land', 2, '看它的影子', 16.01),
  mark('moon', 'land', 3, '鹰号着陆', 45.6),
  mark('return', 'lift', 0, '月面起飞', 1.6, 4.3),
  mark('return', 'home', 0, '月背点火', 1.51),
  mark('return', 'entry', 0, '切入大气', 4.52),
  mark('return', 'entry', 4, '落海', 30.8, 32.55),
]

export const watch = marks.map((mark, i) => ({
  ...mark,
  seconds: Math.ceil(((marks[i + 1]?.ride ?? 1) - mark.ride) * rideSeconds) + 2,
}))

export function watchAt(ride: number) {
  // startOf places the playhead 1 ms inside each cut. Match links rounded to the cut.
  return watch.reduce((at, step) => ride >= step.ride - 0.0011 / rideSeconds ? step : at)
}
