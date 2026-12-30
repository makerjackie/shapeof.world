import { SceneAudio } from '~/lib/ambient-audio'

/** Air only while snow is falling. Growing crystals keep their short chime. */
export class Air extends SceneAudio {
  update(strength: number) {
    this.wind(strength === 1 ? .62 : 0, 1450)
  }

  chime(temp: number, wet: number) {
    const c = this.context; if (!c || !this.on || c.state !== 'running') return
    const step = [0, 2, 4, 7, 9][Math.round(-temp) % 5] + 12 * Math.floor(-temp / 12), f = 659.26 * 2 ** (step / 12), now = c.currentTime, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 0.7; g.connect(p).connect(this.master!)
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.05 + 0.07 * wet, now + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2)
    const tones = [1, 2.756, 5.404].map((k, i) => { const o = c.createOscillator(), v = c.createGain(); o.frequency.value = f * k; v.gain.value = [1, 0.22, 0.06][i]; o.connect(v).connect(g); o.start(now); o.stop(now + 2.3 / (i + 1)); return [o, v] as const })
    tones[0][0].addEventListener('ended', () => { tones.flat().forEach(n => n.disconnect()); g.disconnect(); p.disconnect() })
  }
}
