import seatUrl from './audio/seat.m4a?url&no-inline'
import bellUrl from './audio/bell.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  seat: [
    { url: seatUrl, cut: [0.075, 0.159583] },
    { url: seatUrl, cut: [0.244583, 0.361417] },
    { url: seatUrl, cut: [0.446417, 0.66675] },
  ],
  room: { url: '/assets/dougong/v1/audio/room.m4a', cut: [0.055, 29.555] },
  bell: [
    { url: bellUrl, cut: [0.075, 2.108313] },
    { url: bellUrl, cut: [2.193313, 3.853125] },
    { url: bellUrl, cut: [3.938125, 5.680729] },
  ],
} as const
