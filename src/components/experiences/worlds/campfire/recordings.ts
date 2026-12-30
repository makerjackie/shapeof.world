import logUrl from './audio/log.m4a?url&no-inline'
import catchUrl from './audio/catch.m4a?url&no-inline'
import steamUrl from './audio/steam.m4a?url&no-inline'
import lidUrl from './audio/lid.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  coals: { url: '/assets/campfire/v1/audio/coals.m4a', cut: [0.075, 29.385] },
  log: [
    { url: logUrl, cut: [0.075, 0.232771] },
    { url: logUrl, cut: [0.317771, 0.767062] },
    { url: logUrl, cut: [0.852062, 1.029292] },
  ],
  catch: [
    { url: catchUrl, cut: [0.075, 1.125] },
    { url: catchUrl, cut: [1.21, 2.26] },
    { url: catchUrl, cut: [2.345, 3.395] },
  ],
  steam: { url: steamUrl, cut: [0.075, 3.224063] },
  lid: [
    { url: lidUrl, cut: [0.075, 0.152229] },
    { url: lidUrl, cut: [0.237229, 0.375917] },
    { url: lidUrl, cut: [0.460917, 0.553375] },
  ],
} as const
