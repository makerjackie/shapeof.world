import pinUrl from './audio/pin.m4a?url&no-inline'
import turnUrl from './audio/turn.m4a?url&no-inline'
import stopUrl from './audio/stop.m4a?url&no-inline'
import fileUrl from './audio/file.m4a?url&no-inline'
import woodUrl from './audio/wood.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  pin: [
    { url: pinUrl, cut: [0.075, 0.225] },
    { url: pinUrl, cut: [0.31, 0.454063] },
    { url: pinUrl, cut: [0.539063, 0.696438] },
  ],
  turn: { url: turnUrl, cut: [0.075, 0.648333] },
  stop: [
    { url: stopUrl, cut: [0.075, 0.388667] },
    { url: stopUrl, cut: [0.473667, 0.772854] },
    { url: stopUrl, cut: [0.857854, 1.188271] },
  ],
  file: [
    { url: fileUrl, cut: [0.075, 0.341396] },
    { url: fileUrl, cut: [0.426396, 0.956] },
    { url: fileUrl, cut: [1.041, 1.751] },
  ],
  wood: [
    { url: woodUrl, cut: [0.075, 0.21475] },
    { url: woodUrl, cut: [0.29975, 0.48175] },
    { url: woodUrl, cut: [0.56675, 0.732167] },
  ],
} as const
