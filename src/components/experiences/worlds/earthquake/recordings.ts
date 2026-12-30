import groundUrl from './audio/ground.m4a?url&no-inline'
import fractureUrl from './audio/fracture.m4a?url&no-inline'
import strainUrl from './audio/strain.m4a?url&no-inline'
import blockUrl from './audio/block.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  ground: { url: groundUrl, cut: [0.045, 21.145] },
  fracture: [
    { url: fractureUrl, cut: [0.075, 1.488833] },
    { url: fractureUrl, cut: [1.573833, 2.987667] },
    { url: fractureUrl, cut: [3.072667, 4.4865] },
  ],
  strain: [
    { url: strainUrl, cut: [0.075, 0.318] },
    { url: strainUrl, cut: [0.403, 0.646] },
    { url: strainUrl, cut: [0.731, 0.96] },
  ],
  block: [
    { url: blockUrl, cut: [0.075, 0.193958] },
    { url: blockUrl, cut: [0.278958, 0.418063] },
    { url: blockUrl, cut: [0.503062, 0.643417] },
  ],
} as const
