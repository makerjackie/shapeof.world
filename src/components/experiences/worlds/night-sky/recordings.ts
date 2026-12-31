import switchUrl from './audio/switch.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  trees: { url: '/assets/night-sky/v1/audio/trees.m4a', cut: [0.075, 28.895] },
  switch: [
    { url: switchUrl, cut: [0.075, 0.169625] },
    { url: switchUrl, cut: [0.254625, 0.334354] },
    { url: switchUrl, cut: [0.419354, 0.504417] },
  ],
} as const
