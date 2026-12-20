/**
 * The three classroom questions. They live in two places: on the stage (the 课堂 card,
 * ClassroomCard.tsx, whose buttons jump to the moments below) and in the catalog entry
 * (fieldNotes '课堂讨论', where the hub keeps them). Every number in them is read off the
 * simulation here, at the moment the card jumps to, formatted the way the screen shows it;
 * classroom.test.ts checks that the catalog text is exactly these templates filled in, in both
 * languages. Chinese is the source; the English templates live in the override dictionary.
 */

import { forceTable } from './force-panel'
import { fillTemplate, fixed, MINUS, signed, thousands } from './format'
import { forcesAt, sampleMission, type Mission } from './mission'
import { heldMoment, pilotSetup, replay, summarize, type PilotLevel } from './play-mode'

/** Land just after an event, as the phase buttons do. */
const EVENT_LEAD = 0.25
/** Question 2 lights the engine this many seconds before level 1's one moment. */
const Q2_EARLY = -3

/** A moment a question's button opens, paused, with the forces panel; or an attempt in the game. */
export type ClassroomMoment = {
  /** Mission time, s, to one decimal (as a share link carries it). Unused for a game attempt. */
  t: number
  /**
   * Camera: far (`phone`) sees the stage in the last seconds; free (`orbit`) or onboard (`top`,
   * looking down the body at the flame) earlier.
   */
  camera: 'phone' | 'orbit' | 'top'
  /** Button label (Chinese source, translated at render). */
  label: string
  /**
   * Opens "你来点火" at this level with the engine lit this long after the one moment that lands
   * (negative: before), paused where the outcome happens, the result card open.
   */
  play?: { level: PilotLevel; fromBest: number }
}

export type ClassroomQuestion = {
  id: 1 | 2 | 3
  /** Short name for the tab. */
  title: string
  /** The question with {placeholders}; `values` fills them. */
  template: string
  values: Record<string, string>
  moments: ReadonlyArray<ClassroomMoment>
}

export const CLASSROOM_TEMPLATES = {
  1: {
    title: '合力和加速度',
    template:
      '拖到距触地 20 秒，打开“受力”：向上那一行推力 {thrust}、重力 {gravity}、阻力 {drag} 千牛，合力 {net} 千牛，质量 {mass} 吨。加速度是多少？再把时间轴往后拖 5 秒，下降速度从 {sink0} 变成 {sink5} 米每秒，对得上吗？',
  },
  2: {
    title: '为什么早点火反而落不下来',
    template:
      '在“你来点火”第一关（油门固定在 {k}），比最佳时刻早 {d} 秒点火：箭体在 {stop} 米高处速度就到了零，接着往上飞。那一刻最小推力 {fmin} 千牛，重力 {w} 千牛。为什么它停住以后不能悬停，只能往上飞？参考飞行里，着陆点火刚开始时“最小推力 ÷ 重力”是 {start}，触地前是 {end}，这个比为什么越来越大？要能悬停，需要什么条件？',
  },
  3: {
    title: '返航点火的动量',
    template:
      '返航点火的 {duration} 秒里，“向下游”那一行的推力一直是 {thrust} 千牛，水平速度从 {vh0} 变成 {vh1} 米每秒。动量的方向为什么反过来了？按开始时的质量 {mass0} 吨算，速度应该变多少？实际变了约 {dv} 米每秒，多出来的从哪里来？',
  },
} as const

/** Shown under the questions, on the stage and in the catalog. */
export const CLASSROOM_NOTE = '题里的数都由模型算出（部分质量和推力待核对，见来源页）。'

/** One decimal, as a share link carries the time. */
function tenth(t: number): number {
  return Math.round(t * 10) / 10
}

/** A speed as the readouts show it: one decimal under 100 m/s, whole numbers above. */
function readoutSpeed(value: number): string {
  return Math.abs(value) < 100 ? fixed(Math.abs(value), 1) : thousands(Math.abs(value))
}

/** A signed horizontal speed as the readouts show it. */
function readoutSigned(value: number): string {
  return Math.abs(value) < 100 ? signed(value, 1) : signed(value)
}

export function classroomQuestions(mission: Mission): Array<ClassroomQuestion> {
  const { events } = mission

  // 1. Twenty seconds out: the up row of the forces table, then five seconds on.
  const q1a = tenth(events.touchdown - 20)
  const q1b = tenth(q1a + 5)
  const f1 = forcesAt(mission, q1a)
  const t1 = forceTable(f1)
  const up = (id: string) => t1.rows.find((row) => row.id === id)?.up ?? 0

  // 2. The game, level 1, lit 3 s before the one moment that lands: it stops in the air and
  // climbs; and the lowest thrust over weight as the reference burn lights and just before
  // touchdown, divided as the screen shows the two numbers.
  const setup = pilotSetup(mission)
  const early = summarize(replay(setup, 1, heldMoment(setup).best + Q2_EARLY))
  const q2a = tenth(events.landingBurn + EVENT_LEAD)
  const q2b = tenth(events.touchdown - 0.1)
  const t2a = forceTable(forcesAt(mission, q2a))
  const t2b = forceTable(forcesAt(mission, q2b))

  // 3. The boostback: thrust along the ground, the horizontal speed before and after.
  const q3a = tenth(events.boostback + EVENT_LEAD)
  const q3b = tenth(events.coast + EVENT_LEAD)
  const f3 = forceTable(forcesAt(mission, q3a))
  const s3a = sampleMission(mission, q3a)
  const s3b = sampleMission(mission, q3b)
  const vh0 = readoutSigned(s3a.horizontalSpeed)
  const vh1 = readoutSigned(s3b.horizontalSpeed)
  // The change a student works out from the two numbers on the screen.
  const shown = (text: string) => Number(text.replace(MINUS, '-').replace(/[+,]/g, ''))

  return [
    {
      id: 1,
      ...CLASSROOM_TEMPLATES[1],
      values: {
        thrust: signed(up('thrust')),
        gravity: signed(up('gravity')),
        drag: signed(up('drag')),
        net: signed(t1.net.up),
        mass: fixed(f1.mass / 1000, 1),
        sink0: readoutSpeed(sampleMission(mission, q1a).verticalSpeed),
        sink5: readoutSpeed(sampleMission(mission, q1b).verticalSpeed),
      },
      moments: [
        { t: q1a, camera: 'phone', label: '距触地 20 秒' },
        { t: q1b, camera: 'phone', label: '再过 5 秒' },
      ],
    },
    {
      id: 2,
      ...CLASSROOM_TEMPLATES[2],
      values: {
        k: `${Math.round(setup.heldThrottle * 100)}%`,
        d: `${Math.abs(Q2_EARLY)}`,
        stop: `${Math.round(early.stopAltitude ?? 0)}`,
        fmin: thousands((early.minThrust ?? 0) / 1000),
        w: thousands((early.weight ?? 0) / 1000),
        start: fixed(t2a.minThrustToWeight, 2),
        end: fixed(t2b.minThrustToWeight, 2),
      },
      moments: [
        { t: 0, camera: 'phone', label: '试一试：早 3 秒点火', play: { level: 1, fromBest: Q2_EARLY } },
        // Before the last 20 s the ship cameras film nothing: the onboard camera looks down the
        // body at the flame (the free camera's view put it behind the readouts: r4 review).
        { t: q2a, camera: 'top', label: '着陆点火开始' },
        { t: q2b, camera: 'phone', label: '触地前' },
      ],
    },
    {
      id: 3,
      ...CLASSROOM_TEMPLATES[3],
      values: {
        // To a tenth, as the jump buttons show the two moments (r4 review: 38 against 2:24 → 3:03).
        duration: fixed(mission.boostback.end - mission.boostback.start, 1),
        thrust: signed(f3.rows.find((row) => row.id === 'thrust')?.along ?? 0),
        vh0,
        vh1,
        mass0: fixed(s3a.mass / 1000, 1),
        dv: thousands(Math.abs(shown(vh0) - shown(vh1))),
      },
      moments: [
        { t: q3a, camera: 'orbit', label: '返航点火开始' },
        { t: q3b, camera: 'orbit', label: '返航点火结束' },
      ],
    },
  ]
}

export { fillTemplate }

/** The catalog body: the three questions numbered 1. 2. 3., then the note, one per line. */
export function classroomBody(questions: ReadonlyArray<ClassroomQuestion>, translate: (text: string) => string = (text) => text): string {
  return [...questions.map((q) => `${q.id}. ${fillTemplate(translate(q.template), q.values)}`), translate(CLASSROOM_NOTE)].join('\n')
}
