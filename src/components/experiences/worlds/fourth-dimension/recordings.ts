import steelUrl from './audio/steel.m4a?url&no-inline'
import paperUrl from './audio/paper.m4a?url&no-inline'
import duckUrl from './audio/duck.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  steel: [
    { url: steelUrl, cut: [0.075, 0.261125] },
    { url: steelUrl, cut: [0.346125, 1.000125] },
    { url: steelUrl, cut: [1.085125, 1.577667] },
  ],
  paper: [
    { url: paperUrl, cut: [0.075, 0.443812] },
    { url: paperUrl, cut: [0.528813, 0.990813] },
    { url: paperUrl, cut: [1.075813, 1.425708] },
  ],
  duck: [
    { url: duckUrl, cut: [0.075, 0.912979] },
    { url: duckUrl, cut: [0.997979, 1.907812] },
    { url: duckUrl, cut: [1.992812, 2.792771] },
  ],
} as const
