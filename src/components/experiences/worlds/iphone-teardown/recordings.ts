import glassUrl from './audio/glass.m4a?url&no-inline'
import flexUrl from './audio/flex.m4a?url&no-inline'
import buttonUrl from './audio/button.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  glass: [
    { url: glassUrl, cut: [0.075, 0.245667] },
    { url: glassUrl, cut: [0.330667, 0.599667] },
    { url: glassUrl, cut: [0.684667, 1.083667] },
  ],
  flex: [
    { url: flexUrl, cut: [0.075, 0.143417] },
    { url: flexUrl, cut: [0.228417, 0.356729] },
    { url: flexUrl, cut: [0.441729, 0.480187] },
  ],
  button: [
    { url: buttonUrl, cut: [0.075, 0.153] },
    { url: buttonUrl, cut: [0.238, 0.316] },
    { url: buttonUrl, cut: [0.401, 0.479] },
  ],
} as const
