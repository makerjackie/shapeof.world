import { useCallback, useEffect, useRef, useState } from 'react'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { usePausedAudio } from '~/components/experiences/world-kit'
import { ScopedWorld } from '~/components/experiences/scoped-world/ScopedWorld'
import type { createScopedRuntime } from '~/components/experiences/scoped-world/runtime'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber } from '~/lib/share-state'
import english from './content.en.json'
import css from './styles/stage.css?raw'
import html from './stage.html?raw'
import { mount } from './runtime.js'

/** Where the visitor is: a mode, and the module, cabin, device or build step within it. */
type Place = { mode: number; part?: number; step?: number; room?: number; item?: number; unit?: number; view?: number }

export function Tiangong({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const [audioPaused, setAudioPaused] = useState(false)
  usePausedAudio(audioPaused)
  const [place, setPlace] = useState<Place>(() => ({
    mode: readNumber(incoming, 'mode', 0, { min: 0, max: 4 }),
    part: readNumber(incoming, 'part', -1, { min: -1, max: 6 }),
    step: readNumber(incoming, 'step', 0, { min: 0, max: 5 }),
    room: readNumber(incoming, 'room', 0, { min: 0, max: 3 }),
    item: readNumber(incoming, 'item', -1, { min: -1, max: 9 }),
    view: readNumber(incoming, 'view', -1, { min: -1, max: 4 }),
    unit: readNumber(incoming, 'unit', -1, { min: -1, max: 4 }),
  }))
  // A language change mounts the stage again and returns to the same place.
  const latest = useRef(place)
  const sound = useWorldSounds(recordings)
  const room = useRef(place.mode === 2 ? place.room : undefined)
  useEffect(() => {
    if (place.mode !== 2 || audioPaused) {
      sound.stop()
      room.current = undefined
      return
    }
    sound.bed('vent', 1)
    if (place.room !== undefined && room.current !== undefined && room.current !== place.room) {
      haptic('tap', .53)
      sound.play('seal', .86)
    }
    room.current = place.room
  }, [place.mode, place.room, audioPaused, sound])
  latest.current = place
  const capture = useRef<(() => string | null) | null>(null)
  const start = useCallback((environment: ReturnType<typeof createScopedRuntime>['environment']) => {
    capture.current = null
    mount(environment, { start: latest.current, report: setPlace, setAudioPaused, camera: (take: () => string | null) => { capture.current = take } })
  }, [])
  useShareableState({ state: place })
  useShareCapture(useCallback(() => capture.current?.() ?? null, []))
  return <ScopedWorld id="tiangong" label={tx('中国空间站')} controls={controls} html={html} css={css} mount={start} dictionary={english} fullBleed words="#mast, #intro, #inspect, #payload, #flow, #history, #inside, #anatomy, #shoot, #modes, #guide, #tools, #beacons, #shade" />
}
