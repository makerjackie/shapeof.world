import { afterEach, expect, it } from 'vitest'
import { opensAtBench } from './museum-entry'

afterEach(() => localStorage.clear())

it('opens the cabinet on every visit unless the link points at the lamp bench', () => {
  expect(opensAtBench('', false)).toBe(false)
  expect(opensAtBench('table', false)).toBe(false)
  expect(opensAtBench('unexpected', false)).toBe(false)
  for (const step of ['tubes', 'scan', 'sign']) expect(opensAtBench(step, false)).toBe(true)
})

it('does not change its mind for new or returning visitors', () => {
  expect(opensAtBench('', false)).toBe(false)
  localStorage.setItem('oneworld:periodic-table:visited:v1', '1')
  localStorage.setItem('oneworld:periodic-table:museum:elements:v1', '[]')
  expect(opensAtBench('', false)).toBe(false)
  expect(opensAtBench('scan', false)).toBe(true)
})

it('always photographs the cabinet for the cover', () => {
  for (const step of ['', 'table', 'tubes', 'scan', 'sign']) expect(opensAtBench(step, true)).toBe(false)
})
