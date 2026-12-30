import thunderUrl from './audio/thunder.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  weather: { url: '/assets/frontscope/v1/audio/weather.m4a', cut: [0.075, 25.585] },
  thunder: [
    { url: thunderUrl, cut: [0.075, 2.477] },
    { url: thunderUrl, cut: [2.562, 4.861] },
    { url: thunderUrl, cut: [4.946, 7.07425] },
  ],
} as const
