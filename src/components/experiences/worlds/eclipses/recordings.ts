import bellUrl from './audio/bell.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  shore: { url: '/assets/eclipses/v1/audio/shore.m4a', cut: [0.075, 29.035] },
  bell: { url: bellUrl, cut: [0.075, 2.108313] },
} as const
