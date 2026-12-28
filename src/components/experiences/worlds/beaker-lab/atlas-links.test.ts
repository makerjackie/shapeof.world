import { expect, it } from 'vitest'
import { reactorFrom } from './atlas-runner'

it('rejects a partial trajectory and invalid second cup without losing the first sample', () => {
  const lab = reactorFrom({ rx: 'lime', n: '2', b: 'bad', side: 'B', x: '.12', path: '00#', gaps: '000', hold: '1' })!
  expect(lab.B).toBeFalsy()
  expect(lab.state.cup).toBe('A')
  expect(lab.A.log).toEqual([{ at: 0, x: .12 }, { at: .4, x: .12 }])
  expect(lab.state.paused).toBe(true)
})

it('retains a deliberately empty comparison and limits microscope progress', () => {
  const lab = reactorFrom({ rx: 'lime', n: '2', b: '0', side: 'A', micro: '1', p: '4', play: '1' })!
  expect(lab.B?.log).toEqual([])
  expect(lab.state.lens).toMatchObject({ open: true, playing: true, progress: 1 })
})
