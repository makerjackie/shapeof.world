import surfaceUrl from './audio/surface.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  surface: [
    { url: surfaceUrl, cut: [0.075, 0.256333] },
    { url: surfaceUrl, cut: [0.341333, 0.669625] },
    { url: surfaceUrl, cut: [0.754625, 1.312563] },
  ],
} as const
