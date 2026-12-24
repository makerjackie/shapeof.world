/** Placeholder until the pitch is built. */
import type { Frame } from './road'
import type { Pictures, Stage } from './stage'
import type { Live } from './theatre'
export type PlaceId = 'here'
export class Ground {
  constructor(_p: Pictures, _e: boolean, _f: Frame) {}
  resize(_f: Frame) {}
  update(_l: Live, _d: number, _t: number, _r: number) {}
  draw(stage: Stage) { stage.gl.setRenderTarget(stage.light); stage.gl.clear() }
  down(_x: number, _y: number) {} move(_dx: number, _dy: number, _x: number, _y: number) {} up() {} roll(_d: number) {}
  marks(): { id: string; x: number; y: number; show: boolean }[] { return [] }
  dispose() {}
}
