/**
 * 页面和计算之间的往来。页面说“从哪种地开始、手在哪、雨多大、时间多快”，
 * 这边只要地形在变，就一张一张把新的地形寄回去。
 */
import { GRID } from './landscape-model'
import { STILL, Simulation, type Drive, type Frame, type Ground } from './simulation'

export type FromPage = {
  start?: Ground
  drive?: Drive
  /** 用完的两张表寄回来接着写，不用每次新开。 */
  spare?: readonly [Float32Array, Float32Array]
}
export type ToPage = Frame

/** 两张新地形之间至少隔多久（毫秒）。 */
const BEAT_MS = 32

export function runLoop(post: (frame: ToPage, transfer: Transferable[]) => void) {
  const simulation = new Simulation()
  const table = () => new Float32Array(GRID * GRID * 4)
  const spare: Array<readonly [Float32Array, Float32Array]> = [[table(), table()], [table(), table()], [table(), table()]]
  let drive = STILL
  let last = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let fresh = false

  const turn = () => {
    timer = undefined
    const now = performance.now()
    const changed = simulation.advance(drive, Math.min(0.12, (now - last) / 1000))
    last = now
    fresh = changed || fresh
    const tables = fresh ? spare.pop() : undefined
    if (tables) {
      fresh = false
      post(simulation.frame(...tables), [tables[0].buffer, tables[1].buffer])
    }
    if (fresh || simulation.busy(drive)) timer = setTimeout(turn, Math.max(0, BEAT_MS - (performance.now() - now)))
  }
  return (message: FromPage) => {
    if (message.spare) spare.push(message.spare)
    if (message.start) {
      simulation.start(message.start)
      fresh = true
    }
    if (message.drive) drive = message.drive
    if (timer !== undefined || (message.spare && !fresh)) return
    last = performance.now() - BEAT_MS
    timer = setTimeout(turn, 0)
  }
}
