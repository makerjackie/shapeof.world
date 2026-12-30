import valveUrl from './audio/valve.m4a?url&no-inline'
import switchUrl from './audio/switch.m4a?url&no-inline'
import gateUrl from './audio/gate.m4a?url&no-inline'
import splashUrl from './audio/splash.m4a?url&no-inline'
import metroUrl from './audio/metro.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  street: { url: '/assets/city-cutaway/v1/audio/street.m4a', cut: [0.075, 29.085] },
  valve: [
    { url: valveUrl, cut: [0.075, 0.262062] },
    { url: valveUrl, cut: [0.347062, 0.580146] },
    { url: valveUrl, cut: [0.665146, 0.845396] },
  ],
  switch: [
    { url: switchUrl, cut: [0.075, 0.169625] },
    { url: switchUrl, cut: [0.254625, 0.334354] },
    { url: switchUrl, cut: [0.419354, 0.504417] },
  ],
  gate: [
    { url: gateUrl, cut: [0.075, 0.211146] },
    { url: gateUrl, cut: [0.296146, 0.741083] },
    { url: gateUrl, cut: [0.826083, 1.344354] },
  ],
  splash: [
    { url: splashUrl, cut: [0.075, 0.601104] },
    { url: splashUrl, cut: [0.686104, 1.119896] },
    { url: splashUrl, cut: [1.204896, 1.553083] },
  ],
  metro: { url: metroUrl, cut: [0.075, 4.475] },
} as const
