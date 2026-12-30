import liftUrl from './audio/lift.m4a?url&no-inline'
import doorUrl from './audio/door.m4a?url&no-inline'
import switchUrl from './audio/switch.m4a?url&no-inline'
import barcodeUrl from './audio/barcode.m4a?url&no-inline'
import reportUrl from './audio/report.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  hall: { url: '/assets/hospital/v1/audio/hall.m4a', cut: [0.065, 26.955] },
  lift: { url: liftUrl, cut: [0.075, 1.391188] },
  door: [
    { url: doorUrl, cut: [0.075, 0.211146] },
    { url: doorUrl, cut: [0.296146, 0.741083] },
    { url: doorUrl, cut: [0.826083, 1.344354] },
  ],
  switch: [
    { url: switchUrl, cut: [0.075, 0.143417] },
    { url: switchUrl, cut: [0.228417, 0.356729] },
    { url: switchUrl, cut: [0.441729, 0.480187] },
  ],
  barcode: [
    { url: barcodeUrl, cut: [0.075, 0.168979] },
    { url: barcodeUrl, cut: [0.253979, 0.327979] },
    { url: barcodeUrl, cut: [0.412979, 0.501083] },
  ],
  report: [
    { url: reportUrl, cut: [0.075, 0.655] },
    { url: reportUrl, cut: [0.74, 1.077229] },
    { url: reportUrl, cut: [1.162229, 1.824854] },
  ],
} as const
