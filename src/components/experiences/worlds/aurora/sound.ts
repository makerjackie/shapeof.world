import { SceneAudio } from '~/lib/ambient-audio'

export type Mood = { /** Kilometres above the shore; null in the views from far away. */ height: number | null; sea: boolean; /** How strong the lights are, 0 to 1. */ glow: number }

export class ShoreSound extends SceneAudio {
  update({ height, sea }: Mood) {
    // Shore air recedes with the shore. The lights themselves make no sound.
    this.wind(sea && height !== null && height < 2 ? .63 * Math.exp(-height / .75) : 0, 1150)
  }
}
