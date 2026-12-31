import terraceUrl from './audio/terrace.m4a?url&no-inline'
import cupUrl from './audio/cup.m4a?url&no-inline'
import stepUrl from './audio/step.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  terrace: { url: terraceUrl, cut: [0.075, 23.585] },
  cup: [
    { url: cupUrl, cut: [0.075, 0.290458] },
    { url: cupUrl, cut: [0.375458, 0.835458] },
    { url: cupUrl, cut: [0.920458, 1.380458] },
  ],
  step: [
    { url: stepUrl, cut: [0.075, 0.454042] },
    { url: stepUrl, cut: [0.539042, 0.628854] },
    { url: stepUrl, cut: [0.713854, 0.912188] },
  ],
} as const
