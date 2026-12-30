import rustleUrl from './audio/rustle.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  rustle: [
    { url: rustleUrl, cut: [0.075, 3.935] },
    { url: rustleUrl, cut: [4.02, 7.88] },
    { url: rustleUrl, cut: [7.965, 11.825] },
  ],
} as const
