import needleUrl from './audio/needle.m4a?url&no-inline'
import shuttleUrl from './audio/shuttle.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  needle: [
    { url: needleUrl, cut: [0.075, 0.218354] },
    { url: needleUrl, cut: [0.303354, 0.425354] },
    { url: needleUrl, cut: [0.510354, 0.623354] },
  ],
  shuttle: [
    { url: shuttleUrl, cut: [0.075, 0.172] },
    { url: shuttleUrl, cut: [0.257, 0.335458] },
    { url: shuttleUrl, cut: [0.420458, 0.491458] },
  ],
} as const
