import pointUrl from './audio/point.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  point: [
    { url: pointUrl, cut: [0.075, 0.193958] },
    { url: pointUrl, cut: [0.278958, 0.418063] },
    { url: pointUrl, cut: [0.503062, 0.643417] },
  ],
} as const
