import brushUrl from './audio/brush.m4a?url&no-inline'
import sheetUrl from './audio/sheet.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  brush: [
    { url: brushUrl, cut: [0.075, 0.499563] },
    { url: brushUrl, cut: [0.584562, 1.158208] },
    { url: brushUrl, cut: [1.243208, 2.019396] },
  ],
  sheet: [
    { url: sheetUrl, cut: [0.075, 0.655] },
    { url: sheetUrl, cut: [0.74, 1.077229] },
    { url: sheetUrl, cut: [1.162229, 1.824854] },
  ],
} as const
