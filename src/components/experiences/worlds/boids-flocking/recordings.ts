import flurryUrl from './audio/flurry.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  flurry: [
    { url: flurryUrl, cut: [0.075, 1.119229] },
    { url: flurryUrl, cut: [1.204229, 2.21275] },
    { url: flurryUrl, cut: [2.29775, 3.272937] },
  ],
} as const
