import partUrl from './audio/part.m4a?url&no-inline'
import panUrl from './audio/pan.m4a?url&no-inline'
import shellUrl from './audio/shell.m4a?url&no-inline'
import breakUrl from './audio/break.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  part: [
    { url: partUrl, cut: [0.075, 0.143417] },
    { url: partUrl, cut: [0.228417, 0.356729] },
    { url: partUrl, cut: [0.441729, 0.480187] },
  ],
  pan: [
    { url: panUrl, cut: [0.075, 0.627542] },
    { url: panUrl, cut: [0.712542, 1.241792] },
    { url: panUrl, cut: [1.326792, 1.649729] },
  ],
  shell: [
    { url: shellUrl, cut: [0.075, 0.245667] },
    { url: shellUrl, cut: [0.330667, 0.599667] },
    { url: shellUrl, cut: [0.684667, 1.083667] },
  ],
  break: [
    { url: breakUrl, cut: [0.075, 0.385] },
    { url: breakUrl, cut: [0.47, 0.78] },
    { url: breakUrl, cut: [0.865, 1.175] },
  ],
} as const
