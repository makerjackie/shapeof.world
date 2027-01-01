import gearUrl from './audio/gear.m4a?url&no-inline'
import clipUrl from './audio/clip.m4a?url&no-inline'
import latchUrl from './audio/latch.m4a?url&no-inline'
import massUrl from './audio/mass.m4a?url&no-inline'
import paneUrl from './audio/pane.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  gear: [
    { url: gearUrl, cut: [0.075, 0.243979] },
    { url: gearUrl, cut: [0.328979, 0.496146] },
    { url: gearUrl, cut: [0.581146, 0.772604] },
  ],
  clip: [
    { url: clipUrl, cut: [0.075, 0.156] },
    { url: clipUrl, cut: [0.241, 0.322] },
    { url: clipUrl, cut: [0.407, 0.472833] },
  ],
  latch: [
    { url: latchUrl, cut: [0.075, 0.283583] },
    { url: latchUrl, cut: [0.368583, 0.574917] },
    { url: latchUrl, cut: [0.659917, 0.89625] },
  ],
  mass: [
    { url: massUrl, cut: [0.075, 0.754] },
  ],
  pane: [
    { url: paneUrl, cut: [0.075, 0.334] },
    { url: paneUrl, cut: [0.419, 0.673] },
    { url: paneUrl, cut: [0.758, 1.025] },
  ],
} as const
