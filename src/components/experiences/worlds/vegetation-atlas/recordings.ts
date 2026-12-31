import leafUrl from './audio/leaf.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  canopy: { url: '/assets/vegetation-atlas/v1/audio/canopy.m4a', cut: [0.075, 25.615] },
  leaf: [
    { url: leafUrl, cut: [0.075, 0.683812] },
    { url: leafUrl, cut: [0.768812, 1.0405] },
    { url: leafUrl, cut: [1.1255, 1.468854] },
  ],
} as const
