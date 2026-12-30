import blastUrl from './audio/blast.m4a?url&no-inline'
import thunderUrl from './audio/thunder.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  crater: { url: '/assets/volcano/v1/audio/crater.m4a', cut: [0.04833333, 28.96833333] },
  blast: { url: blastUrl, cut: [0.075, 6.041] },
  thunder: [
    { url: thunderUrl, cut: [0.075, 2.477] },
    { url: thunderUrl, cut: [2.562, 4.861] },
    { url: thunderUrl, cut: [4.946, 7.07425] },
  ],
} as const
