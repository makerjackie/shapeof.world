import { encodeShareState, SHARE_STATE_PARAM, type ShareState } from '~/lib/share-state'
import { worldPath, type WorldUrlLocale } from '~/lib/world-urls'
import { DEMO_INPUT, effort, HILL, SAMPLES } from './descent'

export * from './descent'

// At 2% resolution there are 51 legal positions. Simple choices use readable
// percent × duration (in ninths of a second). Even a deliberately noisy trace
// is bounded to three short values. No positions, temperatures or totals are
// trusted from a link. The last sample holds until the stop.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxy'

export function shareInputs(input: readonly number[]): ShareState {
  const values = input.length ? Array.from(input.slice(0, SAMPLES), n => Math.round(effort(n) * 100)) : [0]
  const parts: string[] = []
  for (let i = 0; i < values.length;) {
    let end = i + 1
    while (end < values.length && values[end] === values[i]) end++
    const count = end - i
    parts.push(String(values[i]) + (count > 1 && end < values.length ? 'x' + count : ''))
    if (end === values.length) values.length = i + 1
    i = end
  }
  const plain = parts.join('-')
  if (plain.length <= 64) return { p: plain }
  const code = '~' + values.map(value => alphabet[value / 2]).join('')
  const result: ShareState = { p: code.slice(0, 64) }
  if (code.length > 64) result.p2 = code.slice(64, 128)
  if (code.length > 128) result.p3 = code.slice(128)
  return result
}

/** An empty default leaves an unstarted drive at the top. Explanatory
 * scenes can instead open on the bounded example. */
export function readInputs(args: Record<string, string>, defaultInput: readonly number[] = DEMO_INPUT): number[] {
  const { p, p2 = '', p3 = '' } = args
  const fallback = () => defaultInput.slice()
  if (typeof p !== 'string' || !p || [p, p2, p3].some(k => typeof k !== 'string' || k.length > 64)) return fallback()
  if (p.startsWith('~')) {
    if ((p2 && p.length !== 64) || (p3 && p2.length !== 64)) return fallback()
    const code = p.slice(1) + p2 + p3
    if (code.length > SAMPLES || !/^[A-Za-y]+$/.test(code)) return fallback()
    return Array.from(code, key => alphabet.indexOf(key) / 50)
  }
  if (p2 || p3) return fallback()
  const result: number[] = []
  for (const part of p.split('-')) {
    const match = /^(\d{1,3})(?:x(\d{1,3}))?$/.exec(part)
    if (!match) return fallback()
    const value = Number(match[1]), count = Number(match[2] ?? 1)
    if (value > 100 || value % 2 || !count || count + result.length > SAMPLES) return fallback()
    for (let i = 0; i < count; i++) result.push(value / 100)
  }
  return result
}

const targets = {
  'electric-car': { step: 'compare' },
  'car-teardown': { step: 'descent' },
  'ev-battery': { mode: 'charge', regen: true, soc: HILL.near, cellTemp: HILL.packC },
} as const

/** Ordinary links work on reload and never require another world's renderer. */
export function driveLink(
  id: keyof typeof targets, locale: WorldUrlLocale, input: readonly number[], extra: ShareState = {},
) {
  const state = encodeShareState({ ...targets[id], ...shareInputs(input), ...extra })
  const search = new URLSearchParams({ [SHARE_STATE_PARAM]: state })
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('qa') === '1') {
    search.set('qa', '1')
  }
  return worldPath(id, locale) + '?' + search
}
