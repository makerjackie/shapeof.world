import lockUrl from './audio/lock.m4a?url&no-inline'
import plateUrl from './audio/plate.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  lock: [
    { url: lockUrl, cut: [0.075, 0.143417] },
    { url: lockUrl, cut: [0.228417, 0.356729] },
    { url: lockUrl, cut: [0.441729, 0.480187] },
  ],
  plate: [
    { url: plateUrl, cut: [0.075, 0.245667] },
    { url: plateUrl, cut: [0.330667, 0.599667] },
    { url: plateUrl, cut: [0.684667, 1.083667] },
  ],
} as const
