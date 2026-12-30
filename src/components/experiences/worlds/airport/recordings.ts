import bagUrl from './audio/bag.m4a?url&no-inline'
import scanUrl from './audio/scan.m4a?url&no-inline'
import switchUrl from './audio/switch.m4a?url&no-inline'
import dockUrl from './audio/dock.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  lounge: { url: '/assets/airport/v1/audio/lounge.m4a', cut: [0.075, 28.975] },
  bag: [
    { url: bagUrl, cut: [0.075, 0.920417] },
    { url: bagUrl, cut: [1.005417, 1.364146] },
    { url: bagUrl, cut: [1.449146, 1.852188] },
  ],
  scan: [
    { url: scanUrl, cut: [0.075, 0.168979] },
    { url: scanUrl, cut: [0.253979, 0.327979] },
    { url: scanUrl, cut: [0.412979, 0.501083] },
  ],
  switch: [
    { url: switchUrl, cut: [0.075, 0.169625] },
    { url: switchUrl, cut: [0.254625, 0.334354] },
    { url: switchUrl, cut: [0.419354, 0.504417] },
  ],
  dock: [
    { url: dockUrl, cut: [0.075, 0.417] },
    { url: dockUrl, cut: [0.502, 0.779354] },
    { url: dockUrl, cut: [0.864354, 0.934917] },
  ],
} as const
