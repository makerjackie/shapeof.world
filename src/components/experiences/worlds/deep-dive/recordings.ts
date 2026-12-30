import settleUrl from './audio/settle.m4a?url&no-inline'
import switchUrl from './audio/switch.m4a?url&no-inline'
import ballastUrl from './audio/ballast.m4a?url&no-inline'
import splashUrl from './audio/splash.m4a?url&no-inline'
import sandUrl from './audio/sand.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  cabin: { url: '/assets/deep-dive/v1/audio/cabin.m4a', cut: [0.075, 29.405] },
  settle: [
    { url: settleUrl, cut: [0.075, 0.944] },
    { url: settleUrl, cut: [1.029, 1.715] },
    { url: settleUrl, cut: [1.8, 2.787458] },
  ],
  switch: [
    { url: switchUrl, cut: [0.075, 0.272] },
    { url: switchUrl, cut: [0.357, 0.545708] },
    { url: switchUrl, cut: [0.630708, 0.734458] },
  ],
  ballast: [
    { url: ballastUrl, cut: [0.075, 0.746] },
    { url: ballastUrl, cut: [0.831, 1.473125] },
    { url: ballastUrl, cut: [1.558125, 2.112667] },
  ],
  splash: [
    { url: splashUrl, cut: [0.075, 1.525] },
    { url: splashUrl, cut: [1.61, 3.5] },
    { url: splashUrl, cut: [3.585, 4.605] },
  ],
  sand: { url: sandUrl, cut: [0.075, 2.310479] },
} as const
