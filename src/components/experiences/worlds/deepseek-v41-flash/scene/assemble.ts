import type { SceneProps } from '../contract'
import { memory, opening } from './backbone'
import { context, experts, lookup, output } from './experiments'
import { vision } from './vision'
import type { Assembly } from './space'

export function assemble(p: SceneProps, aspect: number): Assembly {
  const m = build(p, aspect)
  if (p.focus && p.stage !== 'tokens') m.magnify = 1.102
  return m
}

function build(p: SceneProps, aspect: number): Assembly {
  switch (p.stage) {
    case 'tokens': return opening(p, aspect)
    case 'context': return context(p)
    case 'vision': return vision(p)
    case 'ced': return memory(p, false)
    case 'sparse': return memory(p, true)
    case 'moe': return experts(p)
    case 'engram': return lookup(p)
    case 'sample': return output(p)
  }
}
