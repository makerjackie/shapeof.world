import { SceneSounds } from '~/lib/scene-sounds'
import { recordings } from './recordings'

export class Sound extends SceneSounds<keyof typeof recordings> {
  constructor() { super(recordings) }

  /** The two microphone positions share a loop. Flow still separates
   * from the wing at a stall, even with the engine off. */
  update({ wind, torn, engine, turning }: { wind: number; torn: number; engine: number; turning: number }) {
    if (!this.on) return
    const flow = wind * (1.12 + .24 * torn)
    const thrust = engine * (1.16 + .77 * turning)
    this.bank.bed('air', [flow, thrust], 1, 5100 + 4000 * torn)
  }
}
