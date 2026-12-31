import chuteUrl from './audio/chute.m4a?url&no-inline'
import waterUrl from './audio/water.m4a?url&no-inline'
import hatchUrl from './audio/hatch.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  ocean: { url: '/assets/moon-voyage/v1/audio/ocean.m4a', cut: [0.065, 28.985] },
  chute: { url: chuteUrl, cut: [0.075, 2.202] },
  water: { url: waterUrl, cut: [0.075, 2.532] },
  hatch: [
    { url: hatchUrl, cut: [0.075, 0.211146] },
    { url: hatchUrl, cut: [0.296146, 0.741083] },
    { url: hatchUrl, cut: [0.826083, 1.344354] },
  ],
} as const
