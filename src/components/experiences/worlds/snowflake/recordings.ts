import frostUrl from './audio/frost.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  air: { url: '/assets/snowflake/v1/audio/air.m4a', cut: [0.075, 25.845] },
  frost: [
    { url: frostUrl, cut: [0.075, 0.385] },
    { url: frostUrl, cut: [0.47, 0.78] },
    { url: frostUrl, cut: [0.865, 1.175] },
  ],
} as const
