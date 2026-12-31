import stirUrl from './audio/stir.m4a?url&no-inline'
import cupUrl from './audio/cup.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  stir: [
    { url: stirUrl, cut: [0.075, 0.515] },
    { url: stirUrl, cut: [0.6, 0.829063] },
    { url: stirUrl, cut: [0.914063, 1.677062] },
  ],
  cup: [
    { url: cupUrl, cut: [0.075, 0.290458] },
    { url: cupUrl, cut: [0.375458, 0.835458] },
    { url: cupUrl, cut: [0.920458, 1.380458] },
  ],
} as const
