import { useCallback, useRef } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'

// The exhibit is a dry model. Contact, minimum retrigger interval in ms, rate.
const cues = {
  zoom: ['layer', 350, .83], slice: ['edge', 118, .93], enamel: ['model', 95, 1.13],
  dentin: ['model', 95, .97], pulp: ['layer', 110, 1], root: ['layer', 95, .86],
  decay: ['layer', 118, .92], fill: ['press', 148, .84], clean: ['edge', 210, 1.03],
  seal: ['press', 165, 1.12], crown: ['model', 150, 1.07], implant: ['press', 177, .98],
  bite: ['model', 140, .87],
} as const
export type FoleyCue = keyof typeof cues
export type PlayFoley = (cue: FoleyCue, strength?: number) => void

export function useFoley() {
  const { muted, toggleMuted } = useSiteBgm()
  const player = useWorldSounds(recordings)
  const last = useRef(new Map<FoleyCue, number>())
  const silence = useCallback(() => player.stop(), [player])
  const play = useCallback<PlayFoley>((cue, strength = 1) => {
    const [take, gap, speed] = cues[cue]
    const now = performance.now()
    if (!Number.isFinite(strength) || strength <= 0) return
    const since = now - (last.current.get(cue) ?? -Infinity)
    // A continuous slice has one onset, even when the model publishes every frame.
    if (cue === 'slice') last.current.set(cue, now)
    if (since < gap) return
    last.current.set(cue, now)
    if (cue === 'bite' || cue === 'crown' || cue === 'implant') haptic('tap', strength)
    else if (cue !== 'slice') haptic(take === 'press' ? 'tap' : 'tick', .56 * Math.min(1, strength))
    player.play(take, .44 + .48 * Math.min(1, strength), speed)
  }, [player])
  return { play, silence, sound: !muted, toggle: toggleMuted }
}
