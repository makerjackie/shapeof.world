import { describe, expect, it } from 'vitest'

import entry from '~/data/worlds/catalog/computing-engineering/rocket-landing'
import overrides from '~/i18n/experience-en-overrides/rocket-landing.json'

import { CLASSROOM_NOTE, classroomBody, classroomQuestions } from './classroom'
import { fillTemplate, MINUS } from './format'
import { forceTable } from './force-panel'
import { buildReferenceMission, forcesAt, phaseAt, sampleMission } from './mission'
import { EARTH, MERLIN } from './vehicle-spec'

const mission = buildReferenceMission()
const questions = classroomQuestions(mission)
const english = overrides as Record<string, string>

describe('classroom questions', () => {
  it('read their numbers off the simulation, as the screen shows them at the moments they jump to', () => {
    // Literal values, so a change in the model shows up here before it reaches a classroom.
    expect(questions[0].values).toEqual({ thrust: '+577', gravity: '−308', drag: '+85', net: '+354', mass: '31.4', sink0: '227', sink5: '170' })
    // The game's level 1 lit 3 s early stops 389 m up; the ratios divide the numbers as shown
    // (r4 science review: 514 ÷ 326 had shown 1.57).
    expect(questions[1].values).toEqual({ k: '69%', d: '3', stop: '389', fmin: '485', w: '262', start: '1.57', end: '1.81' })
    // r3 science review: the boostback ends at −180 m/s, a change of about 1,805 m/s (not −164 and 1,790).
    // r4: its length to a tenth, as the jump buttons show the two moments (2:24.9 → 3:03.3).
    expect(questions[2].values).toEqual({ duration: '38.4', thrust: '−2,742', vh0: '+1,625', vh1: '−180', mass0: '76.8', dv: '1,805' })
    expect(questions.map((q) => q.moments.map((m) => m.t))).toEqual([
      [425.5, 430.5],
      [0, 416.1, 445.4],
      [144.9, 183.3],
    ])
    expect(questions[1].moments[0].play).toEqual({ level: 1, fromBest: -3 })
  })

  it('jump to the moments the questions describe', () => {
    const [q1, q2, q3] = questions
    expect(mission.events.touchdown - q1.moments[0].t).toBeCloseTo(20, 1)
    expect(q1.moments[1].t - q1.moments[0].t).toBeCloseTo(5, 6)
    expect(phaseAt(mission, q2.moments[1].t)).toBe('landingBurn')
    expect(sampleMission(mission, q2.moments[1].t).engines).toBe(1)
    expect(mission.events.touchdown - q2.moments[2].t).toBeGreaterThan(0)
    expect(mission.events.touchdown - q2.moments[2].t).toBeLessThan(0.2)
    // The ratio a student works out from the two numbers on screen is more than 1.
    const shown = (key: string) => Number(q2.values[key].replace(/,/g, ''))
    expect(shown('fmin') / shown('w')).toBeGreaterThan(1)
    // Boostback: three engines pushing straight back at the first moment, engines off at the second.
    expect(phaseAt(mission, q3.moments[0].t)).toBe('boostback')
    expect(sampleMission(mission, q3.moments[0].t).engines).toBe(3)
    const table = forceTable(forcesAt(mission, q3.moments[0].t))
    expect(table.rows.find((row) => row.id === 'thrust')?.up).toBe(0)
    expect(phaseAt(mission, q3.moments[1].t)).toBe('coast')
    expect(sampleMission(mission, q3.moments[1].t).engines).toBe(0)
    // "The thrust stays at −2,742 kN" holds to the shutdown itself (r4: the last tenth showed 79 %).
    for (let t = q3.moments[0].t; t < mission.boostback.end - 1e-3; t += 0.05) {
      expect(sampleMission(mission, t).throttle, `t=${t.toFixed(2)}`).toBe(1)
      expect(forceTable(forcesAt(mission, t)).rows.find((row) => row.id === 'thrust')?.along).toBe(-2742)
    }
    // The camera that can see the stage then: the far camera in the last 20 s; before it the
    // free camera, or the onboard one riding along.
    const cameras = questions.flatMap((q) => q.moments).filter((m) => !m.play)
    expect(cameras.every((m) => (m.t >= mission.events.touchdown - 20 - 1e-6 ? true : m.camera === 'orbit' || m.camera === 'top'))).toBe(true)
  })

  it('work out from the screen: acceleration, the next five seconds, and the rocket equation', () => {
    const v = (q: (typeof questions)[number], key: string) => Number(q.values[key].replace(MINUS, '-').replace(/[+,]/g, ''))
    const [q1, , q3] = questions
    // 1. +354 kN ÷ 31.4 t = 11.3 m/s²; 227 − 5 × 11.3 = 170.5, and the screen shows 170.
    const a = v(q1, 'net') / v(q1, 'mass')
    expect(a).toBeCloseTo(11.27, 2)
    expect(Math.abs(v(q1, 'sink0') - 5 * a - v(q1, 'sink5'))).toBeLessThan(1)
    // 3. F·t ÷ m = 2,742 × 38 ÷ 76.8 ≈ 1,357 m/s, well short of 1,805: the mass falls to 42.5 t.
    const naive = (Math.abs(v(q3, 'thrust')) * v(q3, 'duration')) / v(q3, 'mass0')
    expect(naive).toBeGreaterThan(1300)
    expect(naive).toBeLessThan(1400)
    const end = sampleMission(mission, q3.moments[1].t).mass
    const rocket = MERLIN.ispVacuum * EARTH.g0 * Math.log((v(q3, 'mass0') * 1000) / end)
    expect(Math.abs(rocket - v(q3, 'dv')) / v(q3, 'dv')).toBeLessThan(0.01)
  })

  it('are the questions of the catalog entry, word for word, in Chinese and in English', () => {
    const note = entry.fieldNotes?.find((field) => field.label === '课堂讨论')
    expect(note?.labelEn).toBe('For the classroom')
    expect(note?.body).toBe(classroomBody(questions))
    for (const q of questions) expect(english[q.template], `English for question ${q.id}`).toBeTruthy()
    expect(english[CLASSROOM_NOTE]).toBeTruthy()
    expect(note?.bodyEn).toBe(classroomBody(questions, (text) => english[text] ?? text))
  })

  it('leave no placeholder unfilled in either language', () => {
    for (const q of questions) {
      expect(fillTemplate(q.template, q.values)).not.toMatch(/\{\w+\}/)
      expect(fillTemplate(english[q.template] ?? '', q.values)).not.toMatch(/\{\w+\}/)
    }
  })
})
