import enterUrl from './audio/enter.m4a?url&no-inline'
import nextUrl from './audio/next.m4a?url&no-inline'
import correctUrl from './audio/correct.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  enter: { url: enterUrl, cut: [0.075, 0.225104] },
  next: [
    { url: nextUrl, cut: [0.075, 0.134979] },
    { url: nextUrl, cut: [0.219979, 0.318312] },
    { url: nextUrl, cut: [0.403313, 0.487688] },
  ],
  correct: [
    { url: correctUrl, cut: [0.075, 0.354229] },
    { url: correctUrl, cut: [0.439229, 0.929229] },
    { url: correctUrl, cut: [1.014229, 1.504229] },
  ],
} as const
