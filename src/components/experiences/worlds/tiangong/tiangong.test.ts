import { describe, expect, it } from 'vitest'
import english from './content.en.json'
import html from './stage.html?raw'
import { coreAft, modules, nodeFace, stops, wings } from './dimensions.js'

const chinese = /[一-鿿]/

describe('Tiangong', () => {
  it('keeps the published dimensions', () => {
    expect(modules.map(module => [module.id, module.length, module.diameter])).toEqual([
      ['tianhe', 16.6, 4.2], ['wentian', 17.9, 4.2], ['mengtian', 17.88, 4.2],
    ])
    expect(coreAft + nodeFace).toBeCloseTo(modules[0].length)
    expect(wings.span).toBeGreaterThan(55)
  })

  it('tells the assembly in date order', () => {
    const dates = stops.map(([date]) => date)
    expect(dates).toEqual([...dates].sort())
  })

  it('has English for every word in the interface', () => {
    const written = [
      ...[...html.matchAll(/>([^<>]+)</g)].map(match => match[1].trim()),
      ...[...html.matchAll(/(?:aria-label|title|alt)="([^"]+)"/g)].map(match => match[1]),
    ].filter(text => chinese.test(text))
    const dictionary: Record<string, string> = english
    expect(written.filter(text => !dictionary[text])).toEqual([])
    expect(Object.values(dictionary).filter(text => chinese.test(text))).toEqual([])
  })
})
