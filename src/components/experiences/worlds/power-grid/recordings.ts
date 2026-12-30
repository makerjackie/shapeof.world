import relayUrl from './audio/relay.m4a?url&no-inline'
import leverUrl from './audio/lever.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  relay: [
    { url: relayUrl, cut: [0.075, 0.169625] },
    { url: relayUrl, cut: [0.254625, 0.334354] },
    { url: relayUrl, cut: [0.419354, 0.504417] },
  ],
  lever: [
    { url: leverUrl, cut: [0.075, 0.211146] },
    { url: leverUrl, cut: [0.296146, 0.741083] },
    { url: leverUrl, cut: [0.826083, 1.344354] },
  ],
} as const
