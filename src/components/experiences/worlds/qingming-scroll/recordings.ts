import oarUrl from './audio/oar.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  river: { url: '/assets/qingming-scroll/v1/audio/river.m4a', cut: [0.075, 27.965] },
  oar: [
    { url: oarUrl, cut: [0.075, 1.579646] },
    { url: oarUrl, cut: [1.664646, 2.099271] },
    { url: oarUrl, cut: [2.184271, 2.782958] },
  ],
} as const
