import gravelUrl from './audio/gravel.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  rain: { url: '/assets/earth-and-nature/v1/audio/rain.m4a', cut: [0.075, 27.675] },
  gravel: [
    { url: gravelUrl, cut: [0.075, 0.848062] },
    { url: gravelUrl, cut: [0.933062, 1.439604] },
    { url: gravelUrl, cut: [1.524604, 1.921875] },
  ],
} as const
