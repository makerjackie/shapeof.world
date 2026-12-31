import keyUrl from './audio/key.m4a?url&no-inline'
import notchUrl from './audio/notch.m4a?url&no-inline'
import bellUrl from './audio/bell.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  key: [
    { url: keyUrl, cut: [0.075, 0.17975] },
    { url: keyUrl, cut: [0.26475, 0.41775] },
    { url: keyUrl, cut: [0.50275, 0.608833] },
  ],
  notch: [
    { url: notchUrl, cut: [0.075, 0.299771] },
    { url: notchUrl, cut: [0.384771, 0.609771] },
    { url: notchUrl, cut: [0.694771, 0.769958] },
  ],
  bell: { url: bellUrl, cut: [0.075, 1.682] },
} as const
