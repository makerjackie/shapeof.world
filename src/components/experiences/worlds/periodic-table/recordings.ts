import glassUrl from './audio/glass.m4a?url&no-inline'
import settleUrl from './audio/settle.m4a?url&no-inline'
import relayUrl from './audio/relay.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  glass: [
    { url: glassUrl, cut: [0.075, 0.245667] },
    { url: glassUrl, cut: [0.330667, 0.599667] },
    { url: glassUrl, cut: [0.684667, 1.083667] },
  ],
  settle: [
    { url: settleUrl, cut: [0.075, 0.193958] },
    { url: settleUrl, cut: [0.278958, 0.418063] },
    { url: settleUrl, cut: [0.503062, 0.643417] },
  ],
  relay: [
    { url: relayUrl, cut: [0.075, 0.169625] },
    { url: relayUrl, cut: [0.254625, 0.334354] },
    { url: relayUrl, cut: [0.419354, 0.504417] },
  ],
} as const
