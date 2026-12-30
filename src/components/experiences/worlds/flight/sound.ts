import { SceneAudio } from '~/lib/ambient-audio'

/** Only the visible airflow and engine change the level. */
export class Sound extends SceneAudio {
  update({ wind, torn, engine, turning }: { wind: number; torn: number; engine: number; turning: number }) {
    const flow = Math.sqrt(wind) * (.72 + .10 * torn)
    const thrust = engine * (.25 + .12 * turning)
    this.wind(Math.min(.78, flow + thrust), 1220)
  }
}
