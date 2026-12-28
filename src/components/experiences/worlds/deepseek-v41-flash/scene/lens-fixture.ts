/** Isolated camera and picking fixture. Uses the same miniature model as the page. */
import type { Lang, SceneProps, Stage } from '../contract'
import { machineModules, stations } from '../pathway'
import { createMini } from '../mini'
import { muteExpert } from '../mini/intervention'
import { panorama } from '../mini/panorama'
import { networkFrame } from '../mini/network'
import type { NetworkOp } from '../mini/network-types'
import { fixture } from './fixture'

export function lensFixture(stage: Stage, op: NetworkOp = 'head', lang: Lang = 'zh', sentence: 0 | 1 = 0): SceneProps {
  const p = fixture(stage, lang, sentence)
  const ids = p.tokens.map(t => t.id)
  const run = createMini().run({ ids, lang, key: 'isolated camera fixture' })
  const net = networkFrame({ run, op, position: ids.length - 1, imageCount: 0, lang })
  const flow = stage === 'flow' ? panorama({ run, op, position: ids.length - 1, imageCount: 0, lang }) : undefined
  return {
    ...p, grid:null,
    explore: {
      net, flow, module: flow ? 2 : stage === 'board' ? 4 : 3 + p.layer,
      modules: stage === 'board' ? stations(3 + p.layer) : machineModules(false),
      node: -1, edge: -1,
    },
  }
}

/** Use a real selected branch or the independent shared expert. A whole-
 * branch mask still retains the explicitly requested inspection channel. */
export function maskFixture(coordinate: number, shared = false, channel = 2) {
  const props = fixture('neurons','zh')
  const ids = props.tokens.map(t => t.id), position = ids.length - 1
  const run = createMini().run({ ids, lang:'zh', key:'mask camera fixture' })
  const gate = run.steps[position].gate
  const expert = shared ? gate.scores.length : gate.selected[0]
  const cut = muteExpert({ run, op:'expert', position, imageCount:0, lang:'zh', channel },expert,coordinate)
  return { props:{...props,grid:null},cut }
}

export function entranceFixture(lang: Lang = 'zh', sentence: 0 | 1 = 0): SceneProps {
  const p = fixture('tokens',lang,sentence)
  const ids = p.tokens.map(t=>t.id)
  const run = createMini().run({ ids,lang,key:'entrance fixture' })
  const req = { run,lang,position:ids.length-1,imageCount:0 }
  const router = networkFrame({...req,op:'router'})
  const mix = networkFrame({...req,op:'mix'})
  const net = networkFrame({...req,op:'head'})
  const flow = panorama({...req,op:'head'})
  return { ...p,grid:null,explore:{ net,flow,entrance:{router,mix},node:-1,edge:-1,module:0,modules:[] } }
}
