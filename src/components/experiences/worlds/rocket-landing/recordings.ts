import touchUrl from './audio/touch.m4a?url&no-inline'
import tickUrl from './audio/tick.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  plume: { url: '/assets/rocket-landing/v1/audio/plume.m4a', cut: [0.075, 26.971] },
  touch: { url: touchUrl, cut: [0.075, 1.644] },
  tick: [
    { url: tickUrl, cut: [0.075, 0.276687] },
    { url: tickUrl, cut: [0.361687, 0.534625] },
    { url: tickUrl, cut: [0.619625, 0.825625] },
  ],
} as const
