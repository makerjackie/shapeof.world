import type { Lang } from '../../contract'
import { compressedIds } from '../../evidence/addresses'
import { candidates, draw } from '../sampling'
import type { DepthCache } from './attention'
import { forward, replay, type Body, type DepthPass } from './forward'
import { depthReadout } from './readout'
import { depthSpec as spec, type DepthMute, type DepthRequest, type DepthRun } from './types'

export { depthLinear, depthLinearOps } from './linear'
export { depthCounts, type DepthCounts, type DepthLayerCounts } from './counts'
export { depthExpert, depthRoute } from './experts'
export { depthReadout, warmDepth } from './readout'
export * from './types'

function validate(r: DepthRequest) {
  const position = r.position ?? r.ids.length - 1
  if (r.lang !== 'zh' && r.lang !== 'en') throw new RangeError('depth language')
  if (!Number.isInteger(position) || position < 0 || position >= r.ids.length || position >= spec.maxTokens) {
    throw new RangeError('invalid depth position or prefix too long')
  }
  for (let i = 0; i <= position; i++) {
    const id = r.ids[i]
    if (!Number.isInteger(id) || !Object.hasOwn(compressedIds, id)) {
      throw new RangeError('expected a verified text token')
    }
  }
  const { temperature = 1, seed = 19, mute } = r
  if (!Number.isFinite(temperature) || temperature < 0 || !Number.isInteger(seed)) {
    throw new RangeError('invalid sampling settings')
  }
  if (mute && (!Number.isInteger(mute.layer) || mute.layer < 0 || mute.layer >= spec.layers ||
    !Number.isInteger(mute.expert) || mute.expert < 0 || mute.expert > spec.sharedId)) {
    throw new RangeError('invalid intervention')
  }
  if(mute?.channel!==undefined && (!Number.isInteger(mute.channel)||mute.channel<0||mute.channel>=spec.expertWidth))
    throw new RangeError('invalid post-SiLU dimension')
  return position
}

function report(r: DepthRequest, ids: readonly number[], body: DepthPass): DepthRun {
  const { lang, temperature = 1, seed = 19 } = r
  const position = ids.length - 1
  const muted = r.mute ? { ...r.mute } : null
  const { embedding, layers, scale, hidden } = body
  const readout = depthReadout(lang)
  const terms = readout.map(row => row.map((w, i) => w * hidden[i]))
  const logits = terms.map(row => row.reduce((sum, v) => sum + v, 0))
  const choices = candidates(lang, logits, temperature)
  return {
    source: 'mini', lang, ids, position, token: ids[position], embedding, layers,
    hidden, scale, readout, terms, logits, choices, draw: draw(choices, seed >>> 0),
    seed: seed >>> 0, temperature, muted,
  }
}

/** Reference execution: start with an empty prefix. Run every token through
 * all forty layers. Only the last token receives the requested intervention. */
export function depthFull(r: DepthRequest): DepthRun {
  const position = validate(r)
  const ids = r.ids.slice(0, position + 1)
  const history: DepthCache[] = []
  for (let i = 0; i < position; i++) history.push(forward(history, ids, i, false).cache)
  const body = forward(history, ids, position, true, r.mute ?? undefined)
  return report(r, ids, body)
}

/** One baseline prefix cache. Only the most recently viewed token retains
 * its 40 detailed layer records. Muted results are never used as a prefix. */
export function createDepth() {
  const history: DepthCache[] = []
  let language: Lang | undefined
  let latest: { position: number; body: Body } | undefined
  let altered: { mute: DepthMute; body: DepthPass } | undefined

  function clear() {
    history.length = 0
    latest = altered = language = undefined
  }

  function run(r: DepthRequest): DepthRun {
    const position = validate(r)
    const { lang } = r
    const ids = r.ids.slice(0, position + 1)
    if (language !== lang) clear()
    language = lang
    let equal = 0
    while (equal < ids.length && history[equal]?.token === ids[equal]) equal++
    if (equal < ids.length) {
      // Roll back ALL banks at the first changed position, including pending pairs.
      history.length = equal
      latest = altered = undefined
      for (let i = equal; i < position; i++) history.push(forward(history, ids, i, false).cache)
    }
    if (latest?.position !== position) {
      const baseline = forward(history, ids, position, true)
      latest = { position, body: baseline }
      if (history.length === position) history.push(baseline.cache)
      altered = undefined
    }
    let body: DepthPass = latest.body
    const muted = r.mute ? { ...r.mute } : null
    if (muted) {
      const { layer, expert } = muted
      if (expert !== spec.sharedId && !body.layers[layer].gate.selected.includes(expert)) {
        throw new RangeError('expert not selected at this layer and position')
      }
      if (!altered || altered.mute.layer !== layer || altered.mute.expert !== expert || altered.mute.channel !== muted.channel) {
        // One isolated position, same causal prefix. All later layers see the
        // new result, including their own routers and global projections.
        altered = { mute: { ...muted }, body: replay(history, ids, latest.body, muted) }
      }
      body = altered.body
    }
    return report(r, ids, body)
  }
  return { run, clear }
}
