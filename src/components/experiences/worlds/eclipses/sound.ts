import { SceneAudio } from '~/lib/ambient-audio'

export type Mood = { /** On the ground, in space, or on the Moon. */ where: 'ground' | 'space' | 'moon'; /** Sunlight left, 0 to 1. */ light: number; /** The sea is near. */ sea: boolean; /** How deep in the shadow, 0 to 1. */ deep: number }

export class ShadowSound extends SceneAudio {
  update({ where, sea }: Mood) {
    this.wind(where === 'ground' && sea ? .65 : 0, 1200)
  }

  bell(high: boolean) {
    const c = this.context
    if (!c || !this.master || !this.on || c.state !== 'running') return
    const now = c.currentTime
    ;[1, 2.01, 2.99, 4.2].forEach((k, i) => {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = (high ? 587.33 : 440) * k
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(.10 / (1 + i * 1.6), now + .015); g.gain.exponentialRampToValueAtTime(.0001, now + 4.5 / (1 + i * .7))
      o.connect(g).connect(this.master!); o.start(now); o.stop(now + 4.6); o.onended = () => { o.disconnect(); g.disconnect() }
    })
  }
}
