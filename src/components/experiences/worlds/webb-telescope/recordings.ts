import catchUrl from './audio/catch.m4a?url&no-inline'
import lockUrl from './audio/lock.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  catch: [
    { url: catchUrl, cut: [0.075, 0.143417] },
    { url: catchUrl, cut: [0.228417, 0.356729] },
    { url: catchUrl, cut: [0.441729, 0.480187] },
  ],
  lock: [
    { url: lockUrl, cut: [0.075, 0.169625] },
    { url: lockUrl, cut: [0.254625, 0.334354] },
    { url: lockUrl, cut: [0.419354, 0.504417] },
  ],
} as const
