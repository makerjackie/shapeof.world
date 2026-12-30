import stepUrl from './audio/step.m4a?url&no-inline'
import switchUrl from './audio/switch.m4a?url&no-inline'
import doorUrl from './audio/door.m4a?url&no-inline'
import lidUrl from './audio/lid.m4a?url&no-inline'
import chimeUrl from './audio/chime.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  garden: { url: '/assets/inside-a-neighborhood/v1/audio/garden.m4a', cut: [0.075, 28.795] },
  step: [
    { url: stepUrl, cut: [0.075, 0.454042] },
    { url: stepUrl, cut: [0.539042, 0.628854] },
    { url: stepUrl, cut: [0.713854, 0.912188] },
  ],
  switch: [
    { url: switchUrl, cut: [0.075, 0.169625] },
    { url: switchUrl, cut: [0.254625, 0.334354] },
    { url: switchUrl, cut: [0.419354, 0.504417] },
  ],
  door: [
    { url: doorUrl, cut: [0.075, 0.211146] },
    { url: doorUrl, cut: [0.296146, 0.741083] },
    { url: doorUrl, cut: [0.826083, 1.344354] },
  ],
  lid: [
    { url: lidUrl, cut: [0.075, 0.261125] },
    { url: lidUrl, cut: [0.346125, 1.000125] },
    { url: lidUrl, cut: [1.085125, 1.577667] },
  ],
  chime: { url: chimeUrl, cut: [0.075, 1.391188] },
} as const
