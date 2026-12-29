import { DAY, YEAR, utc, type Ephemeris } from './ephemeris'
import type { Passage } from './passages'

export type Chapter = {
  id: string
  title: string
  note: Passage
  target: string
  from: number
  to: number
  duration: number
  at?: number
  photo?: string
  future?: boolean
}
export type Journey = { chapters: Chapter[]; duration: number }
// Page navigation needs names and durations before the user elects to load an ephemeris.
function chaptersFor(mission: 1 | 2, archive?: Ephemeris, date?: number): Journey {
  const start = archive?.start ?? 0, end = archive?.end ?? 0
  const encounter = (id: string) => archive ? archive.encounters.find(e => e.id === id)!.closest : 0
  const chapters: Chapter[] = []
  const add = (chapter: Omit<Chapter, 'from'>) => chapters.push({ ...chapter, from: chapters.at(-1)?.to ?? start })
  add({
    id: 'launch',
    title: '带着地球的声音出发',
    note: mission === 1 ? 'launch-1' : 'launch-2',
    target: 'earth',
    to: start + 3600,
    duration: 22,
  })
  add({
    id: 'outbound',
    title: '借一次行星的力',
    note: 'outbound',
    target: 'overview',
    to: encounter('jupiter') - 2 * DAY,
    duration: 22,
  })
  add({
    id: 'jupiter',
    title: '木星，不再只是远处的一点',
    note: mission === 1 ? 'jupiter-1' : 'jupiter-2',
    target: 'jupiter',
    at: encounter('jupiter'),
    to: encounter('jupiter') + 2 * DAY,
    duration: 42,
    photo: mission === 1 ? 'jupiter' : 'europa',
  })
  if (mission === 1) {
    add({
      id: 'saturn-cruise',
      title: '为一颗卫星改变去向',
      note: 'saturn-cruise-1',
      target: 'overview',
      to: encounter('titan') - 2 * 3600,
      duration: 18,
    })
    add({
      id: 'titan',
      title: '土卫六的面纱',
      note: 'titan',
      target: 'titan',
      at: encounter('titan'),
      to: encounter('titan') + 2 * 3600,
      duration: 27,
      photo: 'titan',
    })
    add({
      id: 'saturn',
      title: '从光环旁离开',
      note: 'saturn-1',
      target: 'saturn',
      at: encounter('saturn'),
      to: encounter('saturn') + DAY,
      duration: 33,
      photo: 'saturn1',
    })
    add({
      id: 'portrait',
      title: '回望，那是我们的全部',
      note: 'portrait',
      target: 'overview',
      at: utc('1990-02-14T04:48:00Z'),
      to: utc('1990-02-14T04:49:00Z'),
      duration: 30,
      photo: 'pale-blue-dot',
    })
  } else {
    add({
      id: 'saturn-cruise',
      title: '接过继续远行的任务',
      note: 'saturn-cruise-2',
      target: 'overview',
      to: encounter('saturn') - 2 * DAY,
      duration: 14,
    })
    add({
      id: 'saturn',
      title: '穿过光环的阴影',
      note: 'saturn-2',
      target: 'saturn',
      at: encounter('saturn'),
      to: encounter('saturn') + DAY,
      duration: 32,
      photo: 'saturn2',
    })
    add({
      id: 'uranus-cruise',
      title: '四年多的寂静',
      note: 'uranus-cruise',
      target: 'overview',
      to: encounter('uranus') - 2 * DAY,
      duration: 14,
    })
    add({
      id: 'uranus',
      title: '横躺着的冰巨星',
      note: 'uranus',
      target: 'uranus',
      at: encounter('uranus'),
      to: encounter('uranus') + DAY,
      duration: 34,
      photo: 'uranus',
    })
    add({
      id: 'neptune-cruise',
      title: '最后一颗行星',
      note: 'neptune-cruise',
      target: 'overview',
      to: encounter('neptune') - DAY,
      duration: 14,
    })
    add({
      id: 'neptune',
      title: '掠过海王星的云顶',
      note: 'neptune',
      target: 'neptune',
      at: encounter('neptune'),
      to: encounter('neptune') + 2 * 3600,
      duration: 36,
      photo: 'neptune',
    })
    add({
      id: 'triton',
      title: '冰冷世界，也有活动',
      note: 'triton',
      target: 'triton',
      at: encounter('triton'),
      to: encounter('triton') + 5 * 3600,
      duration: 27,
      photo: 'triton',
    })
  }
  add({
    id: 'interstellar',
    title: '跨过太阳风的边界',
    note: mission === 1 ? 'interstellar-1' : 'interstellar-2',
    target: 'overview',
    at: utc(mission === 1 ? '2012-08-25T00:00:00Z' : '2018-11-05T00:00:00Z'),
    to: utc(mission === 1 ? '2012-08-26T00:00:00Z' : '2018-11-06T00:00:00Z'),
    duration: 24,
  })
  add({
    id: 'present',
    title: '声音仍在远行',
    note: 'present',
    target: 'overview',
    // Only a dated visit extends the last leg. Legacy scrubs retain their exact timestamps.
    to: Math.max(end, date ?? end),
    duration: 12,
  })
  add({
    id: 'future',
    title: '比一段文明更长的旅程',
    note: mission === 1 ? 'future-1' : 'future-2',
    target: 'future',
    to: end + 40000 * YEAR,
    duration: 32,
    future: true,
  })
  return { chapters, duration: chapters.reduce((s, c) => s + c.duration, 0) }
}
export function makeJourney(data: Ephemeris, date?: number): Journey {
  return chaptersFor(data.mission, data, date)
}
export function segmentsFor(mission: 1 | 2) {
  const journey = chaptersFor(mission)
  return journey.chapters.map(({ id, title, duration, target }, index) => ({
    id, title, duration, at: chapterStart(journey, index),
    focus: id === 'launch' ? 'probe' : target === 'overview' || target === 'future' ? null : 'encounter',
  }))
}
export function sampleJourney(journey: Journey, elapsed: number) {
  let start = 0
  for (let index = 0; index < journey.chapters.length; index++) {
    const chapter = journey.chapters[index]
    if (elapsed <= start + chapter.duration || index === journey.chapters.length - 1) {
      const progress = Math.max(0, Math.min(1, (elapsed - start) / chapter.duration))
      let time: number
      if (chapter.at) {
        // Reserve most of the screen time for the closest ±30 minutes.
        const a = Math.max(chapter.from, chapter.at - 1800),
          b = Math.min(chapter.to, chapter.at + 1800)
        const knots = [
          [0, chapter.from],
          [0.25, a],
          [0.5, chapter.at],
          [0.75, b],
          [1, chapter.to],
        ]
        let i = 0
        while (i < 3 && progress > knots[i + 1][0]) i++
        const [x, t] = knots[i],
          [y, u] = knots[i + 1]
        time = t + ((u - t) * (progress - x)) / (y - x)
      } else if (chapter.future) time = chapter.from + (chapter.to - chapter.from) * (Math.expm1(progress * 5) / Math.expm1(5))
      else time = chapter.from + (chapter.to - chapter.from) * progress
      return { chapter, index, progress, time, start }
    }
    start += chapter.duration
  }
  throw new Error('Empty journey')
}
export function chapterStart(journey: Journey, index: number) {
  return journey.chapters.slice(0, index).reduce((s, c) => s + c.duration, 0)
}
