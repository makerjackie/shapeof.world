import { afterEach, expect, it, vi } from 'vitest'
import { cabinetFirst, rememberVisit } from './museum-entry'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('offers the experiment once while explicit shares and poster capture take priority', () => {
  expect(cabinetFirst(undefined, false)).toBe(false)
  expect(cabinetFirst('table', false)).toBe(true)
  expect(cabinetFirst('unexpected', false)).toBe(false)
  rememberVisit()
  expect(cabinetFirst(undefined, false)).toBe(true)
  for (const step of ['tubes', 'scan', 'sign']) {
    expect(cabinetFirst(step, false)).toBe(false)
    expect(cabinetFirst(step, true)).toBe(true)
  }
})

it('recognises an earlier cabinet visit even before a specimen was collected', () => {
  localStorage.setItem('oneworld:periodic-table:museum:elements:v1', '[]')
  expect(cabinetFirst(undefined, false)).toBe(true)
})

it('keeps both entrances available with unavailable storage', () => {
  vi.stubGlobal('localStorage', undefined)
  expect(rememberVisit).not.toThrow()
  expect(cabinetFirst(undefined, false)).toBe(false)
  expect(cabinetFirst('table', false)).toBe(true)
})
