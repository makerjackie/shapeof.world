import tickUrl from './audio/tick.m4a?url&no-inline'
import ratchetUrl from './audio/ratchet.m4a?url&no-inline'
import seatUrl from './audio/seat.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  tick: [
    { url: tickUrl, cut: [0.075, 0.106687] },
    { url: tickUrl, cut: [0.191688, 0.247854] },
    { url: tickUrl, cut: [0.332854, 0.415333] },
  ],
  ratchet: [
    { url: ratchetUrl, cut: [0.075, 0.155] },
    { url: ratchetUrl, cut: [0.24, 0.32] },
    { url: ratchetUrl, cut: [0.405, 0.485] },
  ],
  seat: [
    { url: seatUrl, cut: [0.075, 0.175] },
    { url: seatUrl, cut: [0.26, 0.36] },
    { url: seatUrl, cut: [0.445, 0.545] },
  ],
} as const
