import sealUrl from './audio/seal.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  vent: { url: '/assets/tiangong/v1/audio/vent.m4a', cut: [0.07833333, 27.08833333] },
  seal: [
    { url: sealUrl, cut: [0.075, 0.211146] },
    { url: sealUrl, cut: [0.296146, 0.741083] },
    { url: sealUrl, cut: [0.826083, 1.344354] },
  ],
} as const
