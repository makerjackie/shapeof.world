import { expect, it } from 'vitest'
import { openLink } from './links'
import { FOOT, TOP } from './model'

it('opens the step a new link names, with its height or warmth', () => {
  expect(openLink({}, '')).toEqual({ step: 'foot' })
  expect(openLink({ step: 'climb', h: '1500' }, '')).toMatchObject({ step: 'climb', height: 1500 })
  expect(openLink({ step: 'warm', warm: '9' }, '')).toMatchObject({ step: 'warm', warming: 4 })
  expect(openLink({ step: 'nowhere', h: '99999' }, '')).toMatchObject({ step: 'foot', height: TOP })
})
it('opens the nearest step for links from the old classroom version', () => {
  expect(openLink({}, '#chapter=mountain&biome=broadleaf&altitude=48').step).toBe('climb')
  expect(openLink({}, '#chapter=mountain&altitude=0').height).toBe(FOOT)
  expect(openLink({}, '#chapter=mountain&altitude=100').height).toBe(TOP)
  for (const [chapter, step] of [['overview', 'foot'], ['layers', 'foot'], ['biomes', 'climb'], ['seasons', 'line'], ['succession', 'warm'], ['unknown', 'foot']]) expect(openLink({}, `#chapter=${chapter}`).step).toBe(step)
})
