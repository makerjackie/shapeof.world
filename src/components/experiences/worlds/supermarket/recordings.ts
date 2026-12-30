import pickUrl from './audio/pick.m4a?url&no-inline'
import placeUrl from './audio/place.m4a?url&no-inline'
import tickUrl from './audio/tick.m4a?url&no-inline'
import cutUrl from './audio/cut.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  aisle: { url: '/assets/supermarket/v1/audio/aisle.m4a', cut: [0.075, 24.735] },
  pick: [
    { url: pickUrl, cut: [0.075, 0.264625] },
    { url: pickUrl, cut: [0.349625, 0.53925] },
    { url: pickUrl, cut: [0.62425, 0.813875] },
  ],
  place: [
    { url: placeUrl, cut: [0.075, 0.443812] },
    { url: placeUrl, cut: [0.528813, 0.990813] },
    { url: placeUrl, cut: [1.075813, 1.425708] },
  ],
  tick: [
    { url: tickUrl, cut: [0.075, 0.153] },
    { url: tickUrl, cut: [0.238, 0.316] },
    { url: tickUrl, cut: [0.401, 0.479] },
  ],
  cut: [
    { url: cutUrl, cut: [0.075, 0.155729] },
    { url: cutUrl, cut: [0.240729, 0.313521] },
    { url: cutUrl, cut: [0.398521, 0.4895] },
  ],
} as const
