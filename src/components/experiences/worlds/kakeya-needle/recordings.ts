import snowUrl from './audio/snow.m4a?url&no-inline'
import tipUrl from './audio/tip.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  snow: [
    { url: snowUrl, cut: [0.075, 0.283] },
    { url: snowUrl, cut: [0.368, 0.696] },
    { url: snowUrl, cut: [0.781, 1.271] },
  ],
  tip: [
    { url: tipUrl, cut: [0.075, 0.276] },
    { url: tipUrl, cut: [0.361, 0.450604] },
    { url: tipUrl, cut: [0.535604, 0.595417] },
  ],
} as const
