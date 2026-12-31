import snipUrl from './audio/snip.m4a?url&no-inline'
import flyUrl from './audio/fly.m4a?url&no-inline'
import takeUrl from './audio/take.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  snip: [
    { url: snipUrl, cut: [0.075, 0.155729] },
    { url: snipUrl, cut: [0.240729, 0.313521] },
    { url: snipUrl, cut: [0.398521, 0.4895] },
  ],
  fly: [
    { url: flyUrl, cut: [0.075, 0.655] },
    { url: flyUrl, cut: [0.74, 1.077229] },
    { url: flyUrl, cut: [1.162229, 1.824854] },
  ],
  take: [
    { url: takeUrl, cut: [0.075, 0.162021] },
    { url: takeUrl, cut: [0.247021, 0.351917] },
    { url: takeUrl, cut: [0.436917, 0.541917] },
  ],
} as const
