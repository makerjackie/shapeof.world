import { useEffect, useState } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

type Voice = 'key' | 'notch' | 'bell'

export class Typewriter {
  private bank = new SoundBank(recordings, {}, 4)
  private last = -Infinity

  listen() { return this.bank.listen() }

  play(voice: Voice, level = 1) {
    const t = performance.now()
    if (voice !== 'bell' && t - this.last < 45) return
    this.last = t
    if (voice === 'key' && level === 1) haptic('tick', .7)
    else if (voice === 'notch' || voice === 'bell') haptic('tick', .39)
    this.bank.play(voice, voice === 'bell' ? .94 : .41 + level * .49)
  }
}

export function useTypewriter() {
  const { muted, toggleMuted } = useSiteBgm()
  const [typewriter] = useState(() => new Typewriter())
  useEffect(() => typewriter.listen(), [typewriter])
  return { typewriter, sound: !muted, toggle: toggleMuted }
}
