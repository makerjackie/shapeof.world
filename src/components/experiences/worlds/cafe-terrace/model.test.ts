import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PLACES, STEPS, chapterOf, drained, readPlace, viewOf, withoutYellow } from './model'

const read = (file: string) => readFileSync(resolve(process.cwd(), 'src/components/experiences/worlds/cafe-terrace', file), 'utf8')

describe('the way through', () => {
  it('opens old and unknown links at the beginning', () => {
    expect(readPlace({})).toEqual({ step: 'street', yellow: 1 })
    expect(readPlace({ step: 'attic', yellow: '0' })).toEqual({ step: 'street', yellow: 1 })
    expect(readPlace({ step: 'yellow', yellow: '0' })).toEqual({ step: 'yellow', yellow: 0 })
    expect(readPlace({ step: 'walk', yellow: '0' })).toEqual({ step: 'walk', yellow: 1 })
    expect(STEPS.every(step => chapterOf[step])).toBe(true)
  })
  it('has a place in the street for every view the page asks for', () => {
    const street = read('runtime.js')
    for (const view of new Set(STEPS.flatMap(step => PLACES.map(spot => viewOf(step, spot))))) expect(street).toMatch(new RegExp(`\\n ${view}:\\{p:`))
  })
})

describe('taking the yellow out', () => {
  it('leaves every blue of the sky exactly as it was', () => {
    // The very colours runtime.js paints the sky with.
    const sky = read('runtime.js').match(/function makeSky\(\)[^]*?const blues=\[[^\]]*\]/)![0].match(/#[0-9a-f]{6}/g)!
    expect(sky.length).toBeGreaterThan(12)
    for (const hex of sky) { const blue = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number]; expect(withoutYellow(blue, 0), hex).toEqual(blue) }
  })
  it('takes the warmth out of the terrace, and gives it back', () => {
    const terrace = [0.9, 0.72, 0.2] as const
    expect(withoutYellow(terrace, 1)).toEqual([...terrace])
    const [r, g, b] = withoutYellow(terrace, 0)
    expect(b).toBeGreaterThan(g); expect(g).toBeGreaterThan(r)
    // Green is blue with yellow in it: without the yellow the blue is left.
    const leaf = withoutYellow([0.4, 0.52, 0.28], 0)
    expect(leaf[2]).toBeGreaterThan(leaf[1])
    expect(drained(1)).toBe(false); expect(drained(0)).toBe(true)
  })
  it('uses the same numbers in the shader', () => {
    expect(read('runtime.js')).toContain('float warm=smoothstep(-.1,.05,(c.r+c.g)*.5-c.b)*(1.-uYellow);c=mix(c,dot(c,vec3(.3,.59,.11))*mix(vec3(.20,.42,.95),vec3(.82,.90,1.06),smoothstep(.3,.6,c.b)),warm);')
  })
})
