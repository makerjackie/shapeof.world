import type { SceneProps } from '../contract'
import { add, type Assembly, type Block, type Pick, type Print, type V } from './space'

export const mint = 0x57f7d2, cyan = 0x45cefb, periwinkle = 0x9c9aff, gold = 0xffb443
export const ice = 0xe3fbff, navy = 0x18374d, cobalt = 0x4275c3, dim = 0x1a2e42
export const darkInk = 0x341a0c
export const neutral = 0x66819a
export const polarity = (v: number) => v > 0 ? mint : v < 0 ? 0xff806f : neutral
export const peak = (values: readonly number[]) => Math.max(Number.EPSILON, ...values.map(Math.abs))

export function newModel(yaw = .28, pitch = .24, roll = 0): Assembly {
  return { blocks: [], paths: [], lights: [], pose: { yaw, pitch, roll }, magnify: 1 }
}
export function solid(m: Assembly, at: V, size: V, color: number, opt: Partial<Block> = {}) {
  const block = { at, size, color, ...opt }
  m.blocks.push(block)
  return block
}
export function path(m: Assembly, points: V[], color: number, width = 1, moving = false, phase = 0) {
  m.paths.push({ points, color, width, moving, phase })
}
export function light(m: Assembly, at: V, size: number, color: number, strength = .5) {
  m.lights.push({ at, size, color, strength })
}
export function plate(m: Assembly, at: V, size: V, mark: Print, color: number, pick?: Pick, hot = false) {
  return solid(m, at, size, color, { surface: hot ? 'foil' : 'enamel', mark, pick, hot })
}

export function piece(text: string) {
  return text.replace(/^ /u, '▁').replaceAll('\n', '↵')
}
export function chip(m: Assembly, p: SceneProps, center: V, width: number, pads = true) {
  const token = p.tokens[p.selected]
  if (!token) return
  const begin = m.blocks.length
  const h = width * .63, depth = width * .153
  const target: Pick = ['token', p.selected]
  const size: V = [width, h, depth]
  const mark = { title: piece(token.text), detail: String(token.id), ink: darkInk }
  plate(m, center, size, mark, gold, target, true)
  solid(m, add(center, [0, 0, -.56 * depth]), [width * 1.05, h * 1.08, depth * .5], 0xcb7426, { pick: target })
  solid(m, add(center, [0, 0, -.93 * depth]), [width * 1.12, h * 1.18, depth * .43], 0x382519, { pick: target })
  if (pads) {
    // One contact for each coordinate in the miniature embedding. No full-weight activations.
    const n = p.embedding.length
    for (let i = 0; i < n; i++) {
      const padX = ((i + .5) / n - .5) * width * .87
      for (const s of [-1, 1]) {
        solid(m, add(center, [padX, .594 * h * s, -.682 * depth]), [.034 * width, .086 * h, depth * .26], 0xffc76a, { pick: target })
      }
    }
  }
  for (let i = begin; i < m.blocks.length; i++) m.blocks[i].carry = true
  light(m, add(center, [0, 0, depth * .4]), width * 2.8, gold, .19)
  light(m, add(center, [-.45 * width, .43 * h, .6 * depth]), width * .6, 0xffd085, .36)
}
