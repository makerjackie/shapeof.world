import rimUrl from './audio/rim.m4a?url&no-inline'
import boardUrl from './audio/board.m4a?url&no-inline'
import markUrl from './audio/mark.m4a?url&no-inline'

// OpenAI Sound. Times exclude AAC priming and cut padding.
export const recordings = {
  rim: [
    { url: rimUrl, cut: [0.075, 0.290458] },
    { url: rimUrl, cut: [0.375458, 0.835458] },
    { url: rimUrl, cut: [0.920458, 1.380458] },
  ],
  board: [
    { url: boardUrl, cut: [0.075, 0.162021] },
    { url: boardUrl, cut: [0.247021, 0.351917] },
    { url: boardUrl, cut: [0.436917, 0.541917] },
  ],
  mark: [
    { url: markUrl, cut: [0.075, 0.193958] },
    { url: markUrl, cut: [0.278958, 0.418063] },
    { url: markUrl, cut: [0.503062, 0.643417] },
  ],
} as const
