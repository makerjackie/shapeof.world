import startUrl from './audio/start.m4a?url&no-inline'
import downUrl from './audio/down.m4a?url&no-inline'
import bladeUrl from './audio/blade.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  start: { url: startUrl, cut: [0.075, 7.524] },
  down: { url: downUrl, cut: [0.075, 6.442] },
  blade: [
    { url: bladeUrl, cut: [0.075, 0.734687] },
    { url: bladeUrl, cut: [0.819687, 1.221062] },
    { url: bladeUrl, cut: [1.306062, 1.757021] },
  ],
} as const
