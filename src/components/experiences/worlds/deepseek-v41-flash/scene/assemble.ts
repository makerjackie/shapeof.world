import type { SceneProps } from '../contract'
import { memory, opening } from './backbone'
import { depth } from './depth'
import { board } from './board'
import { machine } from './machine'
import { flow } from './flow'
import { neuralOpening } from './neuralOpening'
import { lens, neurons } from './neurons'
import { context, experts, lookup, output } from './experiments'
import { vision } from './vision'
import { clamp, fit, stretchPanel, type Assembly } from './space'

export function assemble(p: SceneProps, aspect: number): Assembly {
  const m = build(p, aspect)
  if (aspect > 2.15 && ['context','sample','engram','moe','sparse','ced'].includes(p.stage)) {
    m.pose = { ...m.pose, roll:m.pose.roll * .36, yaw:m.pose.yaw * .72 }
    const natural = fit(m,100,1).scale / fit(m,1,100).scale
    stretchPanel(m,clamp(aspect / natural,1,2.7),1)
  } else if (aspect < .94 && ['engram','sparse','ced'].includes(p.stage)) {
    stretchPanel(m,1,clamp(1.35 / aspect,1,2.1))
  }
  if (p.focus && p.stage !== 'tokens') m.magnify = 1.102
  return m
}

function build(p: SceneProps, aspect: number): Assembly {
  switch (p.stage) {
    case 'tokens': {
      const signal = neuralOpening(p,aspect)
      if (signal) return signal
      const rack = opening(p, aspect)
      lens(rack, p, aspect)
      return rack
    }
    case 'machine': return p.explore?.signal ? neurons(p,aspect) : p.explore?.depth ? depth(p,p.explore.depth,aspect) : machine(p,aspect)
    case 'board': return board(p, aspect)
    case 'flow': return flow(p, aspect)
    case 'neurons': return neurons(p, aspect)
    case 'context': return context(p, aspect)
    case 'vision': return vision(p,aspect)
    case 'ced': return memory(p, false)
    case 'sparse': return memory(p, true)
    case 'moe': return experts(p,aspect < .94)
    case 'engram': return lookup(p)
    case 'sample': return output(p,aspect < .94)
  }
}
