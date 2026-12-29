import { useCallback, useEffect, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useI18n } from '~/i18n'
import { readOption } from '~/lib/share-state'
import { leaveMuseum, useMuseumRoute } from './museum-route'
import { particleIds, type ParticleId } from './particle-data'
import { Rooms } from './Rooms'
import { STEPS, Weight, type StepId } from './weight/Weight'

/**
 * Five steps from a bathroom scale to the wall with all seventeen particles. The reading rooms behind the wall, and old
 * links to a particle (#museum/u), a topic or a laboratory, are fragments; a shared step travels in `s` like everywhere else.
 */
export function StandardModel({ controls }: { controls: ExperienceControls }) {
  const { locale } = useI18n(), incoming = useIncomingShareState(), route = useMuseumRoute()
  const wall = route.view === 'museum', reading = wall && !!(route.topicId || route.labId || (route.section && route.section !== 'collection')), linked = wall && !reading ? route.particleId ?? null : null
  const [step, setStep] = useState<StepId>(() => wall ? 'wall' : readOption(incoming, 'step', STEPS, 'scale'))
  const [particle, setParticle] = useState<ParticleId | null>(() => linked ?? (readOption(incoming, 'p', ['', ...particleIds] as const, '') || null))
  useEffect(() => { if (wall && !reading) { setStep('wall'); setParticle(linked) } }, [wall, reading, linked])
  useShareableState({ state: step === 'wall' && particle ? { step, p: particle } : { step } })

  const go = useCallback((next: StepId) => { if (next !== 'wall') setParticle(null); leaveMuseum(); setStep(next) }, [])
  const open = useCallback((id: ParticleId | null) => { leaveMuseum(); setParticle(id) }, [])
  if (reading) return <Rooms controls={controls} route={route} />
  return <Weight controls={controls} en={locale === 'en'} step={step} particle={step === 'wall' ? particle : null} onStep={go} onParticle={open} />
}
