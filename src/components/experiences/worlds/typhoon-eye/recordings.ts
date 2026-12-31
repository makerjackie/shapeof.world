import gustUrl from './audio/gust.m4a?url&no-inline'
import thunderUrl from './audio/thunder.m4a?url&no-inline'
import burstUrl from './audio/burst.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  wall: { url: '/assets/typhoon-eye/v1/audio/wall.m4a', cut: [0.075, 28.665] },
  gust: [
    { url: gustUrl, cut: [0.075, 1.875] },
    { url: gustUrl, cut: [1.96, 3.76] },
    { url: gustUrl, cut: [3.845, 5.645] },
  ],
  thunder: [
    { url: thunderUrl, cut: [0.075, 2.477] },
    { url: thunderUrl, cut: [2.562, 4.861] },
    { url: thunderUrl, cut: [4.946, 7.07425] },
  ],
  burst: { url: burstUrl, cut: [0.075, 1.729] },
} as const
