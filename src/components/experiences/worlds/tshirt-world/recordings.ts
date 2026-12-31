import cottonUrl from './audio/cotton.m4a?url&no-inline'
import tagUrl from './audio/tag.m4a?url&no-inline'
import foldUrl from './audio/fold.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  cotton: [
    { url: cottonUrl, cut: [0.075, 0.604708] },
    { url: cottonUrl, cut: [0.689708, 1.196708] },
    { url: cottonUrl, cut: [1.281708, 1.698708] },
  ],
  tag: [
    { url: tagUrl, cut: [0.075, 0.299] },
    { url: tagUrl, cut: [0.384, 0.608] },
    { url: tagUrl, cut: [0.693, 0.917] },
  ],
  fold: [
    { url: foldUrl, cut: [0.075, 0.564187] },
    { url: foldUrl, cut: [0.649187, 0.989458] },
    { url: foldUrl, cut: [1.074458, 1.162417] },
  ],
} as const
